import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

/// Canva "Jeju Morning Sanctuary" palette & Material 3 theme builders for Chant.
/// Sacred and reverent yet warmly vibrant and youthful — understated, never garish.
class LiturgicalTheme {
  LiturgicalTheme._();

  // Brand signature tokens matching our Canva visual pack & Mass PPT Studio
  static const Color canvasLinen = Color(0xFFF6F1E8);
  static const Color paperCard = Color(0xFFFFFDF9);
  static const Color softSand = Color(0xFFF3EDE2);
  static const Color hairlineBorder = Color(0xFFE5DCCB);
  static const Color brandOlive = Color(0xFF3F624D);
  static const Color brandOliveDeep = Color(0xFF2E4B3A);
  static const Color brandOliveSoft = Color(0xFFECF3EE);
  static const Color brandGold = Color(0xFFC4933F);
  static const Color brandGoldSoft = Color(0xFFFCF4E3);
  static const Color inkSlate = Color(0xFF243028);
  static const Color darkSanctuary = Color(0xFF151B17);
  static const Color darkCard = Color(0xFF1E2621);

  static Color seedForLiturgicalColor(LiturgicalColor color) => switch (color) {
        LiturgicalColor.white => const Color(0xFFB37F2C), // Sunlit Sanctuary Gold
        LiturgicalColor.red => const Color(0xFFAE4448), // Warm Terracotta Crimson
        LiturgicalColor.green => const Color(0xFF3E6B52), // Jeju Sanctuary Olive
        LiturgicalColor.violet => const Color(0xFF6B4E8A), // Soft Liturgical Plum
        LiturgicalColor.rose => const Color(0xFFB35977), // Muted Gaudete Rose
      };

  static Color badgeColor(LiturgicalColor color) => switch (color) {
        LiturgicalColor.white => const Color(0xFFB37F2C),
        LiturgicalColor.red => const Color(0xFFAE4448),
        LiturgicalColor.green => const Color(0xFF3E6B52),
        LiturgicalColor.violet => const Color(0xFF6B4E8A),
        LiturgicalColor.rose => const Color(0xFFB35977),
      };

  static Color roleColor(CandidateRole role, ColorScheme cs) => switch (role) {
        CandidateRole.scriptureOrLiturgicalCore => brandOlive,
        CandidateRole.themeMatch => brandGold,
        CandidateRole.congregationFriendly => const Color(0xFF3E6B52),
        CandidateRole.freshAlternative => const Color(0xFF6B4E8A),
      };

  static ThemeData buildTheme({
    required LiturgicalColor liturgicalColor,
    required Brightness brightness,
  }) {
    final seed = seedForLiturgicalColor(liturgicalColor);
    final baseScheme = ColorScheme.fromSeed(
      seedColor: seed,
      brightness: brightness,
    );

    final isLight = brightness == Brightness.light;
    final scheme = isLight
        ? baseScheme.copyWith(
            primary: brandOlive,
            onPrimary: paperCard,
            primaryContainer: brandOliveSoft,
            onPrimaryContainer: brandOliveDeep,
            secondary: seed,
            tertiary: brandGold,
            surface: paperCard,
            onSurface: inkSlate,
            onSurfaceVariant: const Color(0xFF556159),
            outlineVariant: hairlineBorder,
            surfaceContainerLowest: paperCard,
            surfaceContainerLow: const Color(0xFFFBF7EF),
            surfaceContainer: softSand,
            surfaceContainerHigh: const Color(0xFFEDE4D4),
          )
        : baseScheme.copyWith(
            primary: const Color(0xFF8BB89C),
            onPrimary: const Color(0xFF122319),
            primaryContainer: const Color(0xFF284133),
            onPrimaryContainer: const Color(0xFFD8EBDE),
            tertiary: const Color(0xFFE4C481),
            surface: darkSanctuary,
            surfaceContainerLow: darkCard,
            surfaceContainer: const Color(0xFF242D28),
            outlineVariant: const Color(0xFF344039),
          );

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      fontFamily: 'Pretendard Variable',
      fontFamilyFallback: const ['Pretendard', 'Malgun Gothic', 'sans-serif'],
      scaffoldBackgroundColor: isLight ? canvasLinen : darkSanctuary,
      cardTheme: CardThemeData(
        elevation: 0,
        color: isLight ? paperCard : darkCard,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(
            color: isLight ? hairlineBorder : const Color(0xFF344039),
          ),
        ),
        margin: EdgeInsets.zero,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: isLight ? const Color(0xFFFBF7EF) : darkCard,
        selectedColor: isLight ? brandOliveSoft : const Color(0xFF284133),
        side: BorderSide(
          color: isLight ? hairlineBorder : const Color(0xFF344039),
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(999),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          side: BorderSide(
            color: isLight ? const Color(0xFFD4C8B2) : const Color(0xFF3E4C44),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        ),
      ),
      appBarTheme: AppBarTheme(
        centerTitle: false,
        elevation: 0,
        scrolledUnderElevation: 0.5,
        backgroundColor: isLight ? paperCard : darkCard,
        surfaceTintColor: Colors.transparent,
        foregroundColor: isLight ? inkSlate : const Color(0xFFF4F1EA),
        shape: Border(
          bottom: BorderSide(
            color: isLight ? hairlineBorder : const Color(0xFF303B34),
          ),
        ),
      ),
      navigationRailTheme: NavigationRailThemeData(
        backgroundColor: isLight ? paperCard : darkCard,
        indicatorColor: isLight ? brandOliveSoft : const Color(0xFF284133),
        selectedIconTheme: IconThemeData(
          color: isLight ? brandOliveDeep : const Color(0xFFD8EBDE),
        ),
        selectedLabelTextStyle: TextStyle(
          color: isLight ? brandOliveDeep : const Color(0xFFD8EBDE),
          fontWeight: FontWeight.w700,
          fontSize: 13,
        ),
        unselectedLabelTextStyle: TextStyle(
          color: isLight ? const Color(0xFF66726A) : const Color(0xFFA0ABA3),
          fontWeight: FontWeight.w500,
          fontSize: 13,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: isLight ? paperCard : darkCard,
        indicatorColor: isLight ? brandOliveSoft : const Color(0xFF284133),
        surfaceTintColor: Colors.transparent,
      ),
      dividerTheme: DividerThemeData(
        color: isLight ? hairlineBorder : const Color(0xFF303B34),
        thickness: 1,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: isLight ? paperCard : const Color(0xFF242D28),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(
            color: isLight ? const Color(0xFFD4C8B2) : const Color(0xFF3E4C44),
          ),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(
            color: isLight ? const Color(0xFFD4C8B2) : const Color(0xFF3E4C44),
          ),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(
            color: isLight ? brandOlive : const Color(0xFF8BB89C),
            width: 1.5,
          ),
        ),
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      ),
    );
  }
}
