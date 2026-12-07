import 'dart:js_interop';

@JS('window.location.assign')
external void _locationAssign(JSString url);

/// Web implementation for navigating to sibling pages (e.g. `ppt/`).
class ExternalNav {
  ExternalNav._();

  static const bool isSupported = true;

  static void openRelative(String relativePath) {
    _locationAssign(relativePath.toJS);
  }
}
