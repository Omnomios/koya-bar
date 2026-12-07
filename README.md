# Koya Bar

A desktop shell built on [Koya](https://www.koya-ui.com/), for Hyprland and Arch.

<p align="center">
  <img src="docs/screenshots/desktop.jpg" alt="Koya Bar on Hyprland with the network popover open">
</p>

## Why this exists

Koya started here. I wanted UI elements on Hyprland while I was messing around
with Arch, so I wrote a lean Vulkan renderer, wired it straight into Wayland and
reused a UI model I'd already built for games.

It became a real project when I needed to replace Electron. I wanted the
iteration speed and absolute visual control of the web without dragging in a
whole web stack, and the performance and RAM bill that comes with it. That's
why it's JavaScript, with a layout and animation model that feels a bit like
CSS. Koya renders it on the GPU with no browser underneath.

Koya has since grown well beyond that. I use it every day for embedded, desktop
and game UI.

Koya Bar is where the original experiment ended up; a bar, application picker,
notifications, Wi-Fi, settings, a lock screen and a login greeter. It's the
primary shell on my main laptop, and it's the clearest way to show what Koya
can do on a large screen with a keyboard and mouse.

## Why you might want it

It's meant to be looked at. I like text interfaces and they have their place,
but I also like the visual polish and consistency of macOS, and Linux rarely
gets that. Koya Bar has the visual impact of a web stack without the cruft.
Popovers drop in, meters light up segment by segment and busy states animate
rather than printing "Loading…". There's no browser underneath; Koya draws it
on the GPU, and the whole shell sits at around 48 MB of memory.

Most Linux desktops are assembled from parts. The bar comes from one project,
the launcher from another and the lock screen from a third, and each has its
own idea of what a button should look like. Getting them to agree takes a pile
of config files and a fair amount of compromise.

Koya Bar is one shell, from the login screen to the lock screen. Change the
theme once and everything follows it, including the greeter.

That consistency carries through to passwords. Signing in, unlocking the
screen, unlocking an SSH key and approving `sudo` or a system change all happen
in the same dialog, rather than a terminal prompt or a window from some other
toolkit. It names what's asking, and a wrong password shakes it rather than
closing it.

It's also easy to change. The UI is about 7,000 lines of plain JavaScript in
[`apps/`](apps/), with no build step. Native code only appears where the
system demands it; PAM, greetd, polkit and the SSH agent proxy. If you don't
like how something looks or behaves, change it.

<p align="center">
  <a href="docs/screenshots/launcher.jpg"><img src="docs/screenshots/launcher.jpg" width="400" alt="Application picker"></a>
  <a href="docs/screenshots/theme-editor.jpg"><img src="docs/screenshots/theme-editor.jpg" width="400" alt="Theme editor in Settings"></a>
  <a href="docs/screenshots/power.jpg"><img src="docs/screenshots/power.jpg" width="400" alt="Battery and power popover"></a>
  <a href="docs/screenshots/ssh-prompt.jpg"><img src="docs/screenshots/ssh-prompt.jpg" width="400" alt="SSH key passphrase prompt"></a>
  <a href="docs/screenshots/updates.jpg"><img src="docs/screenshots/updates.jpg" width="400" alt="OS updates with repository and AUR packages"></a>
  <a href="docs/screenshots/displays.jpg"><img src="docs/screenshots/displays.jpg" width="400" alt="Displays arrangement and settings"></a>
  <a href="docs/screenshots/volume.jpg"><img src="docs/screenshots/volume.jpg" width="400" alt="Volume popover with sound output selection"></a>
  <a href="docs/screenshots/session-menu.jpg"><img src="docs/screenshots/session-menu.jpg" width="400" alt="Session menu behind the Koya logo"></a>
</p>

## What's included

| | |
| --- | --- |
| **Bar** | Workspaces, clock, OS update count, Caffeine sleep inhibition, network, battery and power modes, volume and notifications, with a bar and wallpaper on every monitor |
| **Application picker** | Search across desktop entries that ignores case and accents, driven entirely from the keyboard |
| **Image Viewer** | Open local JPEG, PNG and WebP images and step through their folder |
| **Settings** | Theme editor with live preview, wallpapers, clock format and update check interval |
| **Displays** | Drag monitors into position; set resolution, refresh rate, scale, rotation, mirroring, VRR, colour and HDR |
| **OS updates** | Official repository and AUR updates, package versions, administrator approval and installation output |
| **Wi-Fi** | Join, forget and manage saved networks |
| **Account** | Profile picture, display name, password and automatic login |
| **Lock screen** | Compositor session lock on every output, authenticated through PAM |
| **Login greeter** | A greetd greeter in the same visual language as the desktop |
| **SSH prompts** | Passphrase prompts for your existing ssh-agent, asked on first use |
| **Authorisation** | Polkit and sudo askpass prompts using the same password dialog |

Controls for hardware or services you don't have are hidden rather than greyed
out.

## Quick start

You'll need Hyprland, a Vulkan driver and Koya 0.7.1 or newer (see
[Requirements](#requirements)).

```bash
git clone https://github.com/Omnomios/koya-bar.git
cd koya-bar
./run.sh
```

To make it your session, add the absolute path to `run.sh` to Hyprland's
startup commands. Run one shell per session, and stop any existing bar or
wallpaper service first.

Each app also runs on its own. Bind `launcher.sh` to a shortcut in place of
`rofi -show drun`, for example:

```bash
./launcher.sh     # Application picker
./settings.sh     # Theme, wallpaper and clock
./displays.sh     # Monitor arrangement, scale and colour
./account.sh      # Profile, password and sign-in options
./wifi.sh         # Wireless networks
./updates.sh      # OS updates (requires the running shell)
./image-viewer.sh # Image Viewer (accepts a local path or file URI)
./lock.sh         # Lock the session
```

The application picker opens as a single search block. Results hang beneath it
on a translucent sheet once you type; press ↓, Tab or Enter on an empty field to
browse every application, and ↑ from the top to fold the list away again.

To frost what shows through the sheet, add a Hyprland layer rule for the
picker's `koya-launcher` namespace to `~/.config/hypr/hyprland.lua`, then run
`hyprctl reload`:

```lua
hl.layer_rule({
  name = "koya-launcher-blur",
  match = { namespace = "^koya-launcher$" },
  blur = true,
  ignore_alpha = 0.6,
})
```

The picker's overlay covers the whole output and is mostly clear, so
`ignore_alpha = 0.6` limits the blur to the block and the sheet (alpha 0.78).
Without the rule, the sheet is plainly translucent.

To add the Koya apps to other launchers and desktop
menus, run `./install-desktop-entries.sh`. It writes to
`${XDG_DATA_HOME:-~/.local/share}/applications`, or to the directory given as
its first argument. Entries point at this checkout, so rerun it after moving the
repo.

For extra translucency, enable Hyprland's blur for layer namespaces beginning
with `koya-`. Float the desktop portal's file chooser so it opens as a dialog.

## Requirements

- Installed Koya **0.7.1 or newer**, its shared assets, and matching Helix
  `dbus`, `hypr` and `process` plugins. Session locking also needs `pam`.
- A working Hyprland session and Vulkan driver.
- Meson, Ninja, a C++17 compiler, pkg-config and the `gio-unix-2.0` and
  `polkit-agent-1` development libraries to build this project's native modules.
- GdkPixbuf development files and image loaders; librsvg for SVG icons.

Install only the services for the features you use:

| Feature | Service or tool |
| --- | --- |
| Network and Wi-Fi | NetworkManager |
| Battery and charge control | UPower |
| Power modes | power-profiles-daemon |
| Audio | PulseAudio or PipeWire's PulseAudio server, with `pactl`; optional pavucontrol for advanced settings |
| Account profiles | AccountsService (`accountsservice` on Arch) |
| Image chooser | xdg-desktop-portal and a file-chooser backend, such as GTK |
| Login greeter | greetd |
| SSH prompts | OpenSSH and an existing ssh-agent |
| Authorisation prompts | polkit; sudo for `sudo -A` |
| OS updates (Arch Linux) | pacman, pacman-contrib (`checkupdates`), sudo; yay, base-devel and git for AUR support |
| Idle locking | hypridle |
| Caffeine | systemd-logind (`org.freedesktop.login1`) |

`run.sh` uses the installed Koya and builds this project's native modules into
`build/`. For a nonstandard installation, set `KOYA_BIN`, `KOYA_ASSET_DIR` and
`KOYA_PLUGIN_DIR` to the executable, its matching shared assets and its
plugins. Assets default to `../share/koya/assets` relative to the executable.

Native modules must match Koya's **Helix plugin ABI**, independently of its
product version. This checkout includes the ABI 2 SDK. Rebuild the native modules
after an SDK update and use a runtime and external plugins built for the same
ABI. An ABI mismatch now reports the plugin and runtime ABI numbers explicitly.

## Bar controls

- **Koya logo:** opens the session menu with Lock, Log Out, supported sleep
  options, Restart and Shut Down. Log Out, Restart and Shut Down ask for
  confirmation. Power actions use logind's normal inhibitors and authorisation.
- **Network:** connection summary, addresses and connectivity; **Configure
  Wi-Fi** opens the Wi-Fi app for joining and managing saved networks.
- **Battery:** status, time estimates, power rate, energy, health and cycles.
  Supported batteries get an individual charge-control switch using UPower's
  configured preset. Available power modes come from power-profiles-daemon.
- **Audio:** click the speaker for volume, mute and **Sound Output** selection.
  Outputs show device icons and a checkmark on the active choice. Selecting
  a device or port changes the default and moves current playback; analogue
  and digital profile changes retain the current input profile when supported.
  The list follows connected devices and the slider follows external changes.
  **Sound Settings** opens pavucontrol when installed.
- **Notifications:** banners and history with actions, dismissal and clear-all.
  History remains in memory until the shell exits.
- **OS updates:** update icon and package count; click to open the updates window.
  `0` means up to date, `…` means checking or installing, `—` means not yet
  checked, and `!` means a check failed or a required tool is missing.
- **Caffeine:** click the coffee-cup icon to inhibit sleep and logind's idle
  actions. The cup turns orange while active; click again to release it. A
  small orange dot beside the cup shows pending activation (click to cancel).
  A warning dot indicates an error (click to retry).
  State is shared between monitors and resets when the session becomes inactive
  or the shell exits. The backend uses [logind's freedesktop `Inhibit` API](https://www.freedesktop.org/software/systemd/man/latest/org.freedesktop.login1.html)
  with a `sleep:idle` block lock, retaining the returned UNIX descriptor until
  released. Screen blanking and automatic locking remain configured by hypridle.

Controls for unavailable hardware or services are omitted. System changes use
the corresponding service's existing authorisation policy.

## Settings

**Theme** opens the theme editor. Edit the base palette and individual surfaces,
text, borders, dividers, highlights, status colours and shadows. The colour
picker supports HSV, RGBA and hex. The preview follows the draft; **Save theme**
applies it to open shell apps. Unsaved drafts survive page navigation and are
discarded when Settings closes. Invalid or unreadable drafts cannot be saved.

**Wallpaper** offers bundled artwork and an image chooser for your own files.
**Show on login screen** shares the selected wallpaper with the greeter for
this account. Imported images are cached and only the selected rendered image
is copied to the greeter's cache.

**Date & time** controls 24/12-hour time, date visibility and seconds. Dates use
ISO `YYYY-MM-DD` format. The bar and lock screen use the same saved options.

Preferences are saved atomically to
`${XDG_CONFIG_HOME:-~/.config}/koya-bar/settings.json`. Settings and Account
release their input and hide while a file chooser or an authorisation prompt
is open.

## Image Viewer

Open an image from the file manager, or choose **Open…** in the viewer. Use
**←** and **→** to step through images in the same folder in filename order.
Scroll to zoom toward the pointer, pinch on a touchscreen to zoom, and drag to
pan. Press **0** to fit the image, **1** for actual pixels, and **Ctrl+O** to
open another file. Press **F11** or click **Fullscreen** to use the whole
display. Move the pointer to the top edge or tap there on a touchscreen to show
the controls. **Esc** leaves fullscreen or closes the window. The viewer
supports JPEG, PNG and WebP images up to 8192 pixels per side.

After installing the desktop entries, set Koya Image Viewer as your default
for the supported types:

```bash
xdg-mime default koya-image-viewer.desktop image/jpeg image/png image/webp
```

Add this rule to `~/.config/hypr/hyprland.lua` to open the viewer centered and
floating over your current workspace:

```lua
hl.window_rule({
  name = "float-koya-image-viewer",
  match = { class = "^koya-image-viewer$" },
  float = true,
  center = true,
})
```

## Displays

Open **Settings → Displays**, the Displays desktop entry, or `./displays.sh`.
Drag monitor tiles to match their physical positions; edges snap together.
Click a tile to select it (displays that are off or mirroring wait as chips
along the bottom of the arrangement). Each display can **Extend** the desktop,
**Mirror** another, or be **Off**; at least one must stay on. An extended
display has resolution, refresh rate, scale and rotation in one card.
**Arrange** lines displays up in a row after a scale or rotation change.
If the compositor rejects the query for all monitors, Koya retries the ordinary
monitor query. That fallback may omit disabled displays, so Displays disables
**Off** and explains why. Apply also rejects attempts to turn a display off in
this mode. **Off** remains available when the all-monitor query works.

Scale choices are calculated for the selected resolution using Hyprland's
whole-pixel and 1/120-step checks. Changing resolution preserves the scale
where possible, or selects the nearest valid value and shows the adjustment.

**Advanced** includes VRR policy, colour depth, colour space, SDR transfer, an
ICC profile, HDR and wide-gamut overrides, SDR brightness/saturation and
luminance levels, a mirrored image (flip) and exact position. These require
Hyprland's Lua monitor API (0.55 or newer); actual support depends on the
display and graphics driver.

**Apply** previews the layout for 20 seconds. **Keep** saves it;
**Revert**, timeout, locking the session, or closing Displays restores the
previous setup. The shell owns the timeout, so it also runs if the app crashes.
It verifies the actual mode and geometry before offering to keep a change.

Layouts are saved atomically in
`${XDG_CONFIG_HOME:-~/.config}/koya-bar/displays.json`, separately for each
connected monitor combination. The shell reapplies confirmed settings after
login, reconnection and Hyprland config reloads. Your Hyprland configuration
file remains editable; the saved display settings take precedence while Koya
Shell runs. To return control to the Hyprland configuration, remove the saved
layout, restart Koya Shell, then reload Hyprland.

## OS updates

Open the updates window from the bar, `./updates.sh`, the desktop entry, or
**Settings → OS updates**. It lists available packages with their installed
and new versions, labels repository and AUR packages, and offers **Check now**.
The running shell owns the checks and installations, sharing results across
all monitors and windows. Failed checks keep the last known results and show
the failure rather than reporting that the system is up to date.

On Arch Linux, install `pacman-contrib` for repository checks and `yay`,
`base-devel` and `git` for AUR support. `base-devel` supplies the package build
tools, including `fakeroot`, GCC and make. Repository checks use
[`checkupdates`](https://man.archlinux.org/man/checkupdates.8.en), which refreshes
a separate database without changing the system's package database or asking
for administrator access. AUR checks use `yay -Qua`. When `yay` is absent,
AUR checks are skipped and its settings option is hidden. Missing repository
tools and network failures appear in the updates window.

**Settings → OS updates → Check interval** offers manual checks only, every
15 or 30 minutes, hourly, every 3, 6 or 12 hours, and daily. The default is
hourly, including a check when the shell starts. Changes apply immediately.
Automatic checks never install packages. **Include AUR packages** is enabled
by default when `yay` is installed and can be disabled for repository-only upgrades. Custom intervals
are accepted in the saved `UpdatesCheckInterval` preference: `0` disables
automatic checks; integer values from `15` to `10080` specify minutes.

**Hide icon when no updates** hides the bar icon when idle with no updates.
It stays visible during checks or installations and when a check fails.
This option is off by default and applies immediately.

**Update** requests administrator approval
through the shell's existing sudo askpass dialog, then runs a full
`yay -Syu` upgrade (or `sudo -A pacman -Syu` with AUR disabled or `yay` absent). AUR builds run
as the current user. The GUI uses `--noconfirm`: package-manager questions use
their default answers and build-file review is skipped. Use your usual terminal
workflow when an upgrade needs interactive review or choices.

The window lists waiting packages by source (Arch Linux, AUR) with the new
version over the old; a new leading version number is shown in the accent
colour, and kernel, firmware, microcode, systemd, glibc and NVIDIA packages are
marked *Restart required*. While installing, the same list shows each
package's progress (read from pacman's and yay's output) with the current step
and package. **Output** shows the package manager's own output. Closing the window leaves the
upgrade running in the shell; reopen it to follow progress. The GUI does not
terminate or time out an installation. A successful installation checks again
to refresh the package list and bar count. Logs remain in memory for the shell's
lifetime.

## Account

The separate Account app edits the current user's AccountsService profile.
Choose a picture, edit your display name and email, or open the password page.
Images are centred, cropped to a square and converted to a 256px PNG. The
greeter and lock screen follow profile changes and fall back to initials when
no image is available. Authentication always uses the login name.

Password changes run through `passwd` on a private terminal. The app reports
the system's refusal and clears password fields after use. Automatic login
requires the greeter installation below and administrator authorisation.

## Application picker

Type to search desktop entries by name, keywords, description or executable;
matching ignores case and accents.

Use Up/Down or Tab to select, Page Up/Down to move through results, Enter to
launch, and Escape to close. Left/Right, Home/End, Backspace and Delete edit the
query; Ctrl+U clears it, Ctrl+W removes a word and Ctrl+A/Ctrl+E move to either
end. Input methods supply text composition. A second invocation is ignored
while the picker is open.

Applications launch through GIO's desktop-entry handling, including terminal
entries, Exec field codes and D-Bus activation.

## Login greeter

<p align="center">
  <a href="docs/screenshots/greeter.jpg"><img src="docs/screenshots/greeter.jpg" width="600" alt="Login greeter"></a>
</p>

The greeter discovers installed Wayland sessions and asks greetd to authenticate
and start the selected session. After logout, greetd shows the greeter again.
Configure the chosen desktop session to start `run.sh` itself.

Build the native modules, then install from a checkout that will remain
accessible before login:

```bash
meson setup build             # --reconfigure if already configured
meson compile -C build
sudo ./install-greeter.sh
```

The installer enables greetd at boot and configures tty1. It installs the
launcher, native modules and automatic-login helpers under `/usr/local`, saves
the previous greetd configuration as `/etc/greetd/config.toml.before-koya`, and
links `/usr/local/share/koya-greeter` to this checkout. JavaScript and assets
remain in the repo for development; rerun the installer after native changes.
System plugins load from their installed locations.

Log out of the desktop before starting the service, for example from SSH:

```bash
sudo systemctl start greetd
```

The raw greeter runs as root for DRM, input-device and VT access. greetd starts
the desktop as the authenticated user. Escape or Back cancels authentication;
secret prompts stay masked. The last account and its opted-in wallpaper are
recalled, and AccountsService supplies its last selected session.

Greeter and desktop session output goes to the journal, keeping startup text
off the VT. Read it with `journalctl -b -t koya-greeter -t koya-session`.

The Account app's **Automatic** switch uses polkit to record automatic login
in `/etc/koya-greeter/autologin`. The installed greetd wrapper builds its runtime
configuration under `/run/koya-greeter/` and adds an initial session for that
account. greetd starts it once at boot; signing out returns to the greeter.

For a preview inside an existing desktop, without real authentication:

```bash
koya -m /usr/share/koya/assets -m . -n build/native/modules -i demos/login-window-preview.js
```

Use any user name and the preview password `koya`. Escape exits the preview.
For raw output, use `sudo ./greeter.sh --preview --raw-tty /dev/tty3` from that
active, available VT. `KOYA_GREETER_WALLPAPER` selects the system wallpaper by
built-in id; `KOYA_GREETER_STATE_DIR` overrides `/var/lib/koya-greeter`.

## Session locking

`lock.sh` creates compositor session-lock surfaces on every output and checks
the current account through PAM. It releases the lock only after authentication
and confirmation that the compositor still owns the lock. Escape clears the
password. Locking works independently of the status shell.

Merge `build/hypridle.example.conf` into your existing hypridle configuration
for idle, sleep and logind lock requests. `KOYA_PAM_SERVICE` selects the PAM
service; the default is `login`. A custom service needs both authentication and
account-policy rules.

## SSH keys

The shell provides a proxy for an existing OpenSSH agent. It discovers paired
private and `.pub` files directly in `~/.ssh`, advertises the public keys and
asks for a passphrase on first use. Only `ssh-add` decrypts the private key;
unlocked keys remain in the upstream agent's memory. No passphrases are saved.

Configure the desktop session's environment before launching SSH clients:

```bash
export KOYA_SSH_UPSTREAM="$XDG_RUNTIME_DIR/ssh-agent.socket"
export SSH_AUTH_SOCK="$XDG_RUNTIME_DIR/koya-ssh/agent.sock"
```

Set the upstream path to your existing agent's socket and keep its service
enabled. Clients must inherit the proxy address; open new terminals after
changing it. Loaded keys retain their confirmation, lifetime and destination
restrictions. Lock and unlock through the proxy so it can track agent locking.

`./ssh-add.sh [options or key paths]` opens a Koya passphrase prompt for manual
loads. Ordinary `ssh-add` remains available for terminal prompts. Keys outside
`~/.ssh` need a manual load; custom `IdentityAgent` settings bypass this proxy.
Closing Koya leaves the upstream agent running but makes the proxy unavailable
until the shell starts again.

## GUI authorisation

Koya registers a polkit agent for its login session. Remove other polkit agents
from the session's startup commands so they do not compete for registration.
Polkit, askpass and SSH key prompts share the existing password dialog and appear
one at a time. Pending requests are cancelled when the session locks, becomes
inactive or prepares to sleep.

<p align="center">
  <a href="docs/screenshots/sudo-prompt.jpg"><img src="docs/screenshots/sudo-prompt.jpg" width="600" alt="Administrator access dialog for sudo -A"></a>
</p>

The dialog says what is asking. Polkit requests are titled with their action,
such as "Switch power profile". For askpass, the shell looks up the process
behind the request: when it's Koya's helper, the dialog shows the command that
started it, such as `sudo -A pacman -Syu`; any other caller is shown as itself,
so it can't borrow sudo's name. This is for your information, not a security
boundary; any program running as you can still draw its own window.

A wrong password keeps the dialog open. It shakes, clears the field and says
so beside the buttons. Polkit allows three attempts per request, matching
sudo's default, and sudo's own retries reopen the dialog already marked as
refused.

For GUI password prompts from applications launched by Hyprland, add these
environment variables to its configuration, using your checkout's absolute path:

```lua
hl.env("SUDO_ASKPASS", "/absolute/path/to/koya-bar/build/native/modules/koya-askpass")
hl.env("SSH_ASKPASS", "/absolute/path/to/koya-bar/build/native/modules/koya-askpass")
```

Log in again so new applications inherit them. `run.sh` also sets these variables
for applications launched by Koya. Use `sudo -A command` to request the GUI;
ordinary `sudo` continues to prompt in the terminal. OpenSSH uses the helper
when it requests askpass. No sudoers or PAM changes are needed.

The Koya lock screen reports its lock state to logind. An alternative locker
must also maintain logind's `LockedHint` for authentication prompts to follow
its lock state.

## Fingerprint support (experimental)

The `feature/fingerprint-auth` branch adds **Account → Sign-in → Fingerprints**
for enrollment and removal using fprintd, fingerprint unlock with a separate
password fallback, and display of fingerprint PAM prompts in the login greeter.
Fingerprint records stay in fprintd; Koya does not store biometric data.

Lock fingerprint authentication uses `Module/pam`'s cancellable `begin()` API
(helix-plugins 0.7.1 build 921 or newer). PAM owns its embedded authentication
worker; Koya translates its messages and outcomes for the lock UI.

On Arch, install `fprintd`, build the native modules, and run `./account.sh` from
this checkout to enroll a finger. Enrollment does not require a PAM change.
Enable lock authentication and optional greetd fingerprint login with:

```bash
sudo python3 ./install-fingerprint.py --greeter
./lock.sh
```

The installer leaves `/etc/pam.d/greetd` unchanged. With `--greeter`, it
selects Koya's separate PAM service through greetd's `[general]` setting.
After choosing an account, the password field is ready immediately. Press
Right with the field empty to start fingerprint authentication (maximum three
tries, ten-second timeout). Enter selects password; the typed secret is sent
only when the normal `Password:` prompt arrives. The method prompt is a choice,
not a credential. A failed password does not start a scan. The Koya service
uses the live greetd stack for passwords and keeps greetd responsible for
account and session checks. Fingerprint selection is refused if the reviewed
Arch auth rules in `greetd`, `system-local-login`, `system-login`, or
`system-auth` change. `pam_securetty` only restricts root and requires greetd
to set PAM_TTY; `pam_nologin` may return PAM_IGNORE when no lockout applies.
The installer preserves custom greetd service choices
and does not restart greetd or change `system-auth`.
Package hooks may run `install-fingerprint.py --package-activate --platform arch`
or `--platform alpine`. Activation requires the packaged Koya greeter command,
stock greetd service and reviewed distro PAM auth rules. Alpine v3.23 uses its
`base-auth` policy from `/etc/pam.d` or `/usr/lib/pam.d`; fingerprint login
retains `pam_nologin` and `pam_env` before scanning. A custom OpenRC greetd
startup, missing module, modified policy, or `/usr/local/bin/koya-greeter`
development command leaves the service unchanged. An exact password-only
`/etc/pam.d/koya-greeter` from an earlier disable also remains opted out;
`--greeter` can enable it manually.
If the older Koya managed fingerprint block is still in `/etc/pam.d/greetd`,
review and restore that file from `greetd.before-koya-fingerprint` before
enabling this separate service. The installer will stop without changing it.
The lock screen shows PAM retry prompts and restarts ended scans automatically.
Retries start after two seconds, backing off to at most 30 seconds if failures
continue. Typing a password cancels both scanning and pending retries. There is no retry
button. Fingerprint unlock also runs PAM account checks. Typing a password cancels the
lock screen's fingerprint transaction before starting password authentication.

The installed shell does not automatically use this checkout. Test enrollment
and locking with the scripts above. For greeter UI testing, `./greeter.sh
--preview` runs the checkout without logging out. The existing
`sudo ./install-greeter.sh` installs this checkout as the greeter (and changes
its greetd configuration); use that only when ready for the real login test.
A fingerprint login cannot unlock a password-encrypted keyring by itself.

To disable fingerprint login and restore the previous greetd service selection:

```bash
sudo python3 ./install-fingerprint.py --greeter --disable
```

The installer keeps `/etc/pam.d/koya-greeter` as a Koya-owned password-only
service. All four PAM groups include `greetd`; it has no fingerprint selector or
`pam_fprintd` rule. A running greetd may still request this service until it is
restarted. Repeating `--disable` is safe, and `--greeter` restores fingerprint
support. Disabling records an opt-out in `/etc/greetd/.koya-fingerprint-disabled`
so a later package upgrade leaves it disabled. The installer refuses local
changes to either Koya service policy.

Before merging, verify on the device: add and remove a finger; cancel enrollment
and retry; unlock with the enrolled finger; ensure an unregistered finger cannot
unlock; type a password during a lock scan; verify a greeter scan failure
returns to account selection without starting a password attempt;
and log in through greetd using both methods. Verify the final enrolled finger
can be removed and password authentication still works. These checks require a
normal desktop session and are not replaced by simulated test results.

Run the fingerprint D-Bus contract against a private fixture (requires
`python-gobject` and permission to create local sockets):

```bash
bash tests/fingerprint-dbus.sh
```

Test the installed PAM plugin and Koya's fingerprint adapter with isolated
fixture credentials and no system PAM changes:

```bash
bash tests/fingerprint-pam.sh
```

This runs the real plugin and its embedded worker with a test-only PAM backend.
It covers live messages, refusals, account checks, unexpected password prompts,
timeout, cancellation races and password handoff. The test skips when sandbox
restrictions prevent private socket IPC; run it in a normal terminal then.

## Develop and test

UI code is in `apps/`, artwork in `assets/`, and native modules in
`native/modules/`. Plugin SDK headers are bundled in `native/sdk/`.

The shell's release version lives in [`VERSION`](VERSION), independently of the
Koya runtime version. Meson and release packaging should use this file. Run
`./run.sh --version` to print it without launching the shell.

Run the model checks in Koya's own JavaScript runtime (no Node.js required):

```bash
bash tests/models.sh
```

For native integration checks:

```bash
meson setup build
meson compile -C build
meson test -C build
./tests/run.sh
```

Native checks cover the SSH proxy, password changes, greetd handoff, automatic
login, charge-control writes, Caffeine inhibitor lifetimes and privileged greeter
file handling. They use
disposable keys, an isolated agent, a private D-Bus and temporary settings and
sockets.

Run the Caffeine checks alone after building the native modules:

```bash
KOYA_PLUGIN_DIR=/path/to/matching/plugins bash tests/caffeine.sh
```

The tests run in Koya against a private logind fixture passing real UNIX file
descriptors. They cover activation, release, permission denial, cancellation,
rapid off/on changes, session inactivity and cleanup on runtime exit. The fixture
requires Python 3 with PyGObject (Gio and GLib). `KOYA_TEST_MODULE_DIR` selects an
isolated build directory when testing another matching runtime/SDK combination.

To preview the updates GUI with fake packages and preferences, run it on a
private D-Bus. No package-manager commands run. The preview exercises the
updates pages, Settings and bar states, saves Vulkan captures under
`/tmp/koya-updates-preview/`, then exits:

```bash
dbus-run-session -- koya -m /usr/share/koya/assets -m . -n build/native/modules -i tests/updates-preview.js
```

`raw-unlock-demo.sh` is a password-screen demo for an active, available VT. It
does not unlock LUKS or change boot configuration. Its demo password is `koya`.

## Licence

Project material is released under Creative Commons Attribution 4.0
International; see [LICENSE](LICENSE) and [NOTICE](NOTICE). The bundled Inter
fonts and QuickJS header retain their original licences.

### Framework hardware controls

The optional sibling project `../framework-dbus` supplies Framework charge,
cooling and lighting controls over the system bus. Install its package or
follow its README. No additional Koya native plugin or Framework CLI is needed.
The power popup gains an adjustable charge ceiling; Settings adds Cooling and
Keyboard & lighting when the service reports supported hardware. UPower still
supplies battery telemetry and charge controls on other devices.

Fan overrides last only while Cooling remains open in the active unlocked
session. Closing the page returns the fans to automatic control. Charge and
lighting persistence follows the firmware; Koya remembers the last chosen
charge ceiling for the enable switch without applying it at login.

Run the JS model tests with `bash tests/models.sh`. For the actual native D-Bus
client against simulated hardware, build the sibling project and run
`bash tests/framework-dbus.sh` from a normal terminal. That test creates a
private session bus and never writes to the real EC. Hardware acceptance steps
are in `../framework-dbus/docs/hardware-testing.md`.
