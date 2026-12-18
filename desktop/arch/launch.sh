#!/usr/bin/bash
program='@PROGRAM@'

for arg in "$@"; do
  case "$arg" in
    --ozone-platform|--ozone-platform=*) exec "$program" "$@" ;;
  esac
done

# Use the verified X11/XWayland path when the session exposes a display.
# Sessions without XWayland use Electron's native backend.
if [[ -n "${DISPLAY:-}" ]]; then
  exec "$program" --ozone-platform=x11 --disable-gpu "$@"
fi

exec "$program" "$@"
