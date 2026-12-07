#pragma once
#include <glib.h>
#include <dlfcn.h>

struct _GdkPixbuf;
struct _GdkPixbufFormat;
struct _GdkPixbufLoader;

// Shell image decoding uses the system loaders through their runtime ABI.
struct PixbufApi {
    using Image = _GdkPixbuf;
    using Loader = _GdkPixbufLoader;

    static const PixbufApi &get() { static const PixbufApi api; return api; }

    template <typename Function>
    Function symbol(const char *name) const {
        return library ? reinterpret_cast<Function>(dlsym(library, name)) : nullptr;
    }

private:
    void *const library = dlopen("libgdk_pixbuf-2.0.so.0", RTLD_LAZY | RTLD_LOCAL);
    PixbufApi() = default;

public:
    _GdkPixbufFormat *(*info)(const char *, int *, int *) = symbol<decltype(info)>("gdk_pixbuf_get_file_info");
    Image *(*load)(const char *, int, int, gboolean, GError **) = symbol<decltype(load)>("gdk_pixbuf_new_from_file_at_scale");
    Image *(*orient)(Image *) = symbol<decltype(orient)>("gdk_pixbuf_apply_embedded_orientation");
    int (*width)(const Image *) = symbol<decltype(width)>("gdk_pixbuf_get_width");
    int (*height)(const Image *) = symbol<decltype(height)>("gdk_pixbuf_get_height");
    gboolean (*save)(Image *, const char *, const char *, char **, char **, GError **) = symbol<decltype(save)>("gdk_pixbuf_savev");

    Loader *(*newLoader)(const char *, GError **) = symbol<decltype(newLoader)>("gdk_pixbuf_loader_new_with_mime_type");
    void (*setSize)(Loader *, int, int) = symbol<decltype(setSize)>("gdk_pixbuf_loader_set_size");
    gboolean (*write)(Loader *, const guchar *, gsize, GError **) = symbol<decltype(write)>("gdk_pixbuf_loader_write");
    gboolean (*close)(Loader *, GError **) = symbol<decltype(close)>("gdk_pixbuf_loader_close");
    Image *(*loadedImage)(Loader *) = symbol<decltype(loadedImage)>("gdk_pixbuf_loader_get_pixbuf");
    const char *(*option)(Image *, const char *) = symbol<decltype(option)>("gdk_pixbuf_get_option");
    gboolean (*hasAlpha)(const Image *) = symbol<decltype(hasAlpha)>("gdk_pixbuf_get_has_alpha");
    Image *(*addAlpha)(const Image *, gboolean, guchar, guchar, guchar) = symbol<decltype(addAlpha)>("gdk_pixbuf_add_alpha");
    const guint8 *(*pixels)(const Image *) = symbol<decltype(pixels)>("gdk_pixbuf_read_pixels");
    int (*stride)(const Image *) = symbol<decltype(stride)>("gdk_pixbuf_get_rowstride");

    bool canRenderFile() const { return info && load && width && height && save; }
    bool canDecodeStream() const {
        return newLoader && setSize && write && close && loadedImage && orient && width && height
            && option && hasAlpha && addAlpha && pixels && stride;
    }
};
