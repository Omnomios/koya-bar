#include "module.hpp"
#include "pixbuf.hpp"
#include <glib/gstdio.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <fcntl.h>
#include <future>
#include <list>
#include <memory>
#include <sys/stat.h>
#include <unistd.h>
#include <vector>

namespace {
struct Unref {
    void operator()(gpointer object) const { g_object_unref(object); }
};
template<typename T> using Object = std::unique_ptr<T, Unref>;
using Text = std::unique_ptr<gchar, decltype(&g_free)>;
using Pixbuf = Object<PixbufApi::Image>;

struct File {
    std::string uri, name;
};

File describe(GFile *file) {
    Text uri(g_file_get_uri(file), g_free);
    Text basename(g_file_get_basename(file), g_free);
    Text name(g_filename_display_name(basename ? basename.get() : "/"), g_free);
    return {uri.get(), name.get()};
}

JSValue fileValue(JSContext *js, const File &file) {
    JSValue value = JS_NewObject(js);
    JS_SetPropertyStr(js, value, "uri", JS_NewString(js, file.uri.c_str()));
    JS_SetPropertyStr(js, value, "name", JS_NewString(js, file.name.c_str()));
    return value;
}

bool imageExtension(const char *name) {
    const auto *extension = strrchr(name, '.');
    if (!extension) return false;
    for (const char *candidate : {".jpg", ".jpeg", ".jpe", ".jfif", ".png", ".webp"})
        if (!g_ascii_strcasecmp(extension, candidate)) return true;
    return false;
}

struct ReadResult {
    std::string error, version;
    std::vector<File> files;
    Pixbuf image;
};

ReadResult readFolder(const std::string &source) {
    ReadResult result;
    Object<GFile> selected(g_file_new_for_uri(source.c_str()));
    Object<GFile> parent(g_file_get_parent(selected.get()));
    if (!parent) return result;
    Text directory(g_file_get_path(parent.get()), g_free);
    if (!directory) return result;
    std::unique_ptr<GDir, decltype(&g_dir_close)> entries(g_dir_open(directory.get(), 0, nullptr), g_dir_close);
    if (!entries) return result;

    struct Entry { File file; std::string sortKey; };
    std::vector<Entry> matches;
    while (const char *name = g_dir_read_name(entries.get())) {
        Object<GFile> candidate(g_file_get_child(parent.get(), name));
        const bool current = g_file_equal(candidate.get(), selected.get());
        if (!current && (name[0] == '.' || !imageExtension(name))) continue;
        Text path(g_file_get_path(candidate.get()), g_free);
        if (!current && !g_file_test(path.get(), G_FILE_TEST_IS_REGULAR)) continue;
        auto file = describe(candidate.get());
        Text sortKey(g_utf8_collate_key_for_filename(file.name.c_str(), -1), g_free);
        matches.push_back({std::move(file), sortKey.get()});
    }
    std::sort(matches.begin(), matches.end(), [](const Entry &a, const Entry &b) {
        return a.sortKey == b.sortKey ? a.file.uri < b.file.uri : a.sortKey < b.sortKey;
    });
    for (auto &entry : matches) result.files.push_back(std::move(entry.file));
    return result;
}

std::string fileVersion(const struct stat &info) {
    return std::to_string(info.st_dev) + ':' + std::to_string(info.st_ino) + ':' + std::to_string(info.st_size)
        + ':' + std::to_string(info.st_mtim.tv_sec) + ':' + std::to_string(info.st_mtim.tv_nsec)
        + ':' + std::to_string(info.st_ctim.tv_sec) + ':' + std::to_string(info.st_ctim.tv_nsec);
}

struct ImageLimits {
    const PixbufApi &decoder;
    uint32_t maxPixels;
    bool oversized = false;

    static void sizePrepared(PixbufApi::Loader *loader, int width, int height, gpointer data) {
        auto &limits = *static_cast<ImageLimits *>(data);
        limits.oversized = width <= 0 || height <= 0 || width > 8192 || height > 8192
            || (limits.maxPixels && static_cast<uint64_t>(width) * height > limits.maxPixels);
        // Avoid allocating a large output pixbuf for an image we will discard.
        if (limits.oversized) limits.decoder.setSize(loader, 1, 1);
    }
};

ReadResult readImage(const std::string &source, uint32_t maxPixels) {
    ReadResult result;
    Object<GFile> file(g_file_new_for_uri(source.c_str()));
    Text path(g_file_get_path(file.get()), g_free);
    struct stat info{};
    const int fd = path ? g_open(path.get(), O_RDONLY | O_CLOEXEC | O_NONBLOCK, 0) : -1;
    if (fd < 0 || fstat(fd, &info) || !S_ISREG(info.st_mode)) {
        if (fd >= 0) close(fd);
        result.error = "This image is unavailable";
        return result;
    }
    const auto closeInput = [](FILE *stream) { fclose(stream); };
    std::unique_ptr<FILE, decltype(closeInput)> input(fdopen(fd, "rb"), closeInput);
    if (!input) {
        close(fd);
        result.error = "This image is unavailable";
        return result;
    }
    std::array<guchar, 64 * 1024> bytes;
    size_t count = fread(bytes.data(), 1, bytes.size(), input.get());
    Text type(g_content_type_guess(nullptr, bytes.data(), count, nullptr), g_free);
    if (!type || (strcmp(type.get(), "image/jpeg") && strcmp(type.get(), "image/png") && strcmp(type.get(), "image/webp"))) {
        result.error = "Could not open this image. Choose a JPEG, PNG or WebP file.";
        return result;
    }
    const auto &decoder = PixbufApi::get();
    if (!decoder.canDecodeStream()) {
        result.error = "The system image decoder is unavailable";
        return result;
    }
    ImageLimits limits{decoder, maxPixels};
    Object<PixbufApi::Loader> loader(decoder.newLoader(type.get(), nullptr));
    if (!loader) {
        result.error = "The decoder for this image format is unavailable";
        return result;
    }
    // One decoder provides both dimensions and pixels, including on systems
    // where even the file-info call launches a separate decoding process.
    g_signal_connect(loader.get(), "size-prepared", G_CALLBACK(ImageLimits::sizePrepared), &limits);
    bool readable = true;
    while (count && !limits.oversized) {
        readable = decoder.write(loader.get(), bytes.data(), count, nullptr);
        if (!readable) break;
        count = fread(bytes.data(), 1, bytes.size(), input.get());
    }
    const bool complete = decoder.close(loader.get(), nullptr);
    if (limits.oversized) {
        result.error = maxPixels ? "The image is too large to preload" : "The image exceeds the 8192 × 8192 pixel limit";
        return result;
    }
    auto *decoded = readable && complete && !ferror(input.get()) ? decoder.loadedImage(loader.get()) : nullptr;
    if (decoded) {
        const char *orientation = decoder.option(decoded, "orientation");
        Pixbuf oriented(orientation && strcmp(orientation, "1") ? decoder.orient(decoded)
            : static_cast<PixbufApi::Image *>(g_object_ref(decoded)));
        if (oriented && decoder.hasAlpha(oriented.get())) result.image = std::move(oriented);
        else if (oriented) result.image.reset(decoder.addAlpha(oriented.get(), false, 0, 0, 0));
    }
    if (result.image) result.version = fileVersion(info);
    else result.error = "Could not decode this image";
    return result;
}

struct Upload {
    const HelixRenderCapabilityV2 *renderer;
    uint32_t window;
    std::string texture;
    Pixbuf image;
    std::promise<bool> done;
    bool uploaded = false;

    static void run(void *data) {
        auto &job = *static_cast<Upload *>(data);
        auto *image = job.image.get();
        const auto &decoder = PixbufApi::get();
        job.uploaded = job.renderer->updateTextureRgba(job.renderer->context, job.window, job.texture.c_str(),
            decoder.pixels(image), decoder.stride(image), decoder.width(image), decoder.height(image),
            true, HELIX_RENDER_TEXTURE_COLOR_SRGB_PREMUL);
    }
    static void complete(void *data) {
        std::unique_ptr<Upload> job(static_cast<Upload *>(data));
        job->done.set_value(job->uploaded);
    }
};

struct ViewerModule: NativeModule {
    const HelixRenderCapabilityV2 *renderer = nullptr;
    struct Job {
        uint32_t window;
        JSValue resolve, reject;
        std::future<ReadResult> reading;
        std::future<bool> uploading;
        std::string texture, version;
        int width = 0, height = 0;
    };
    std::list<Job> jobs;
    unsigned serial = 0;
    using NativeModule::NativeModule;

    JSValue queue(std::string source, bool folder, uint32_t window = 0, uint32_t maxPixels = 0) {
        if (jobs.size() >= 8) return JS_ThrowInternalError(js, "Too many pending image requests");
        if (!folder && !renderer) return JS_ThrowInternalError(js, "Koya's texture renderer is unavailable");
        std::future<ReadResult> reading;
        try {
            reading = std::async(std::launch::async, [source = std::move(source), folder, maxPixels] {
                return folder ? readFolder(source) : readImage(source, maxPixels);
            });
        }
        catch (...) { return JS_ThrowInternalError(js, "Could not start the image reader"); }
        JSValue callbacks[2];
        JSValue promise = JS_NewPromiseCapability(js, callbacks);
        if (JS_IsException(promise)) return promise;
        jobs.push_back({window, callbacks[0], callbacks[1], std::move(reading), {}, {}, {}});
        return promise;
    }

    void finish(Job &job, JSValue value, bool failed = false) {
        JSValue reply = JS_Call(js, failed ? job.reject : job.resolve, JS_UNDEFINED, 1, &value);
        if (JS_IsException(reply)) JS_FreeValue(js, JS_GetException(js));
        JS_FreeValue(js, reply);
        JS_FreeValue(js, value);
        JS_FreeValue(js, job.resolve);
        JS_FreeValue(js, job.reject);
    }

    bool advance(Job &job) {
        using namespace std::chrono_literals;
        if (job.uploading.valid()) {
            if (job.uploading.wait_for(0ms) != std::future_status::ready) return false;
            if (!job.uploading.get()) {
                finish(job, JS_NewString(js, "Could not display this image"), true);
            } else {
                JSValue value = JS_NewObject(js);
                JS_SetPropertyStr(js, value, "texture", JS_NewString(js, job.texture.c_str()));
                JS_SetPropertyStr(js, value, "version", JS_NewString(js, job.version.c_str()));
                JS_SetPropertyStr(js, value, "width", JS_NewInt32(js, job.width));
                JS_SetPropertyStr(js, value, "height", JS_NewInt32(js, job.height));
                finish(job, value);
            }
            return true;
        }
        if (job.reading.wait_for(0ms) != std::future_status::ready) return false;
        auto result = job.reading.get();
        if (!result.error.empty()) {
            finish(job, JS_NewString(js, result.error.c_str()), true);
            return true;
        }
        if (!result.image) {
            JSValue files = JS_NewArray(js);
            for (uint32_t i = 0; i < result.files.size(); ++i)
                JS_SetPropertyUint32(js, files, i, fileValue(js, result.files[i]));
            finish(job, files);
            return true;
        }
        const auto &decoder = PixbufApi::get();
        job.width = decoder.width(result.image.get());
        job.height = decoder.height(result.image.get());
        job.version = std::move(result.version);
        job.texture = "/ram/koya-viewer-" + std::to_string(++serial);
        auto *upload = new Upload{renderer, job.window, job.texture, std::move(result.image), {}};
        job.uploading = upload->done.get_future();
        const auto cancel = [](void *data) {
            static_cast<Upload *>(data)->uploaded = false;
            Upload::complete(data);
        };
        // The render scheduler owns the payload through completion or cancellation.
        if (!renderer->schedule(renderer->context, Upload::run, Upload::complete, cancel, upload)) cancel(upload);
        return false;
    }

    void update() override {
        NativeModule::update();
        for (auto it = jobs.begin(); it != jobs.end();) {
            bool done;
            try { done = advance(*it); }
            catch (...) {
                finish(*it, JS_NewString(js, "Could not read this image"), true);
                done = true;
            }
            if (done) it = jobs.erase(it); else ++it;
        }
    }

    void shutdown() override {
        for (auto &job : jobs) finish(job, JS_NewString(js, "Image viewer closed"), true);
        jobs.clear();  // Join any file reads before the module can unload.
    }
};
}

extern "C" HELIX_PLUGIN_EXPORT int helix_plugin_integrate(JSContext *ctx, const char *name, const HelixPluginHost *host, HelixPluginInstance **out) {
    auto self = std::make_unique<ViewerModule>(ctx);
    if (host && host->abiVersion == HELIX_PLUGIN_ABI_VERSION && host->findCapability)
        self->renderer = static_cast<const HelixRenderCapabilityV2 *>(host->findCapability(host->context, HELIX_PLUGIN_CAPABILITY_RENDER, 2));
    self->functions = {
        {"file", [](NativeModule *base, int argc, JSValueConst *argv) {
            if (argc != 1 || !JS_IsString(argv[0])) return JS_ThrowTypeError(base->js, "file expects a path or URI");
            auto source = NativeModule::string(base->js, argv[0]);
            if (source.empty()) return JS_ThrowTypeError(base->js, "Choose an image file");
            Object<GFile> file(g_file_new_for_commandline_arg(source.c_str()));
            if (!g_file_is_native(file.get())) return JS_ThrowTypeError(base->js, "Choose a local image file");
            return fileValue(base->js, describe(file.get()));
        }},
        {"folder", [](NativeModule *base, int argc, JSValueConst *argv) {
            if (argc != 1 || !JS_IsString(argv[0])) return JS_ThrowTypeError(base->js, "folder expects a file URI");
            return static_cast<ViewerModule *>(base)->queue(NativeModule::string(base->js, argv[0]), true);
        }},
        {"version", [](NativeModule *base, int argc, JSValueConst *argv) {
            if (argc != 1 || !JS_IsString(argv[0])) return JS_ThrowTypeError(base->js, "version expects a file URI");
            Object<GFile> file(g_file_new_for_uri(NativeModule::string(base->js, argv[0]).c_str()));
            Text path(g_file_get_path(file.get()), g_free);
            struct stat info{};
            if (!path || g_stat(path.get(), &info) || !S_ISREG(info.st_mode)) return JS_NULL;
            return JS_NewString(base->js, fileVersion(info).c_str());
        }},
        {"load", [](NativeModule *base, int argc, JSValueConst *argv) {
            uint32_t window, maxPixels = 0;
            if ((argc != 2 && argc != 3) || !JS_IsNumber(argv[0]) || !JS_IsString(argv[1]))
                return JS_ThrowTypeError(base->js, "load expects a window, a file URI and an optional pixel limit");
            if (JS_ToUint32(base->js, &window, argv[0]) < 0) return JS_EXCEPTION;
            if (argc == 3 && JS_ToUint32(base->js, &maxPixels, argv[2]) < 0) return JS_EXCEPTION;
            return static_cast<ViewerModule *>(base)->queue(NativeModule::string(base->js, argv[1]), false, window, maxPixels);
        }}
    };
    if (!self->integrate(name, host, out)) return -1;
    self.release();
    return 0;
}
