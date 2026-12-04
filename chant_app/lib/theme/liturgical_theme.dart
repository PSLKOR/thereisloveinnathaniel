import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

/// Liturgical color helpers and Material 3 theme builders for Chant.
class LiturgicalTheme {
  LiturgicalTheme._();

  static Color seedForLiturgicalColor(LiturgicalColor color) => switch (color) {
        LiturgicalColor.white => const Color(0xFF9A7B2C), // Liturgical Gold
        LiturgicalColor.red => const Color(0xFFA62B2B), // Liturgical Crimson
        LiturgicalColor.green => const Color(0xFF2B6B4F), // Ordinary Green
        LiturgicalColor.violet => const Color(0xFF5D3A7A), // Advent/Lent Violet
        LiturgicalColor.rose => const Color(0xFFB55475), // Gaudete/Laetare Rose
      };

  static Color badgeColor(LiturgicalColor color) => switch (color) {
        LiturgicalColor.white => const Color(0xFFC59B27),
        LiturgicalColor.red => const Color(0xFFC62828),
        LiturgicalColor.green => const Color(0xFF2E7D32),
        LiturgicalColor.violet => const Color(0xFF6A3EA1),
        LiturgicalColor.rose => const Color(0xFFC95A82),
      };

  static Color roleColor(CandidateRole role, ColorScheme cs) => switch (role) {
        CandidateRole.scriptureOrLiturgicalCore => cs.primary,
        CandidateRole.themeMatch => cs.tertiary,
        CandidateRole.congregationFriendly => const Color(0xFF2E7D32),
        CandidateRole.freshAlternative => const Color(0xFF7B5EA7),
      };

  static ThemeData buildTheme({
    required LiturgicalColor liturgicalColor,
    required Brightness brightness,
  }) {
    final seed = seedForLiturgicalColor(liturgicalColor);
    final scheme = ColorScheme.fromSeed(
      seedColor: seed,
      brightness: brightness,
    );

    final isLight = brightness == Brightness.light;
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor:
          isLight ? const Color(0xFFF7F6F3) : scheme.surface,
      cardTheme: CardThemeData(
        elevation: 0,
        color: isLight ? Colors.white : scheme.surfaceContainerLow,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(
            color: scheme.outlineVariant.withValues(alpha: 0.65),
          ),
        ),
        margin: EdgeInsets.zero,
      ),
      chipTheme: ChipThemeData(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
        ),
      ),
      appBarTheme: AppBarTheme(
        centerTitle: false,
        scrolledUnderElevation: 0.5,
        backgroundColor: isLight ? const Color(0xFFF7F6F3) : scheme.surface,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: isLight ? Colors.white : scheme.surfaceContainerHigh,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: scheme.outlineVariant),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: scheme.outlineVariant),
        ),
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      ),
    );
  }
}
