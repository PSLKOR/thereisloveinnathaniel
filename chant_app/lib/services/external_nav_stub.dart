/// Non-web stub for external page navigation.
class ExternalNav {
  ExternalNav._();

  static const bool isSupported = false;

  static void openRelative(String relativePath) {
    // No-op on desktop/mobile native builds.
  }
}
