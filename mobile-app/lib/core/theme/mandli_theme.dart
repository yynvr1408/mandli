import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

/// Refined Stitch-aligned fintech palette and typography system.
class MandliColors {
  MandliColors._();

  static const Color surfaceCanvas = Color(0xFFF6F7F6);
  static const Color surfaceCard = Color(0xFFFFFFFF);
  static const Color surfaceSubtle = Color(0xFFEFF2F0);
  static const Color borderMuted = Color(0xFFDCE1DD);
  static const Color borderStrong = Color(0xFFC4CEC7);

  static const Color brandPrimary = Color(0xFF04432F);
  static const Color brandPrimaryDark = Color(0xFF033022);
  static const Color spruceConsole = Color(0xFF08291E);
  static const Color spruceElevated = Color(0xFF103B2C);

  static const Color positiveEmerald = Color(0xFF0D7A4B);
  static const Color emeraldTint = Color(0xFFE8F5EE);

  static const Color creditTerracotta = Color(0xFFB45309);
  static const Color creditRose = Color(0xFFBD704E);
  static const Color creditTint = Color(0xFFFEF3C7);

  static const Color dangerRed = Color(0xFFB91C1C);
  static const Color dangerTint = Color(0xFFFEE2E2);

  static const Color inkPrimary = Color(0xFF111814);
  static const Color inkSecondary = Color(0xFF556059);
  static const Color inkMuted = Color(0xFF7B8680);
}

class MandliRadii {
  MandliRadii._();

  static const double card = 12.0;
  static const double control = 8.0;
  static const double sheet = 16.0;
  static const double badge = 6.0;
}

class MandliTheme {
  MandliTheme._();

  static TextStyle tabularNumber({
    double fontSize = 18,
    FontWeight fontWeight = FontWeight.w700,
    Color color = MandliColors.inkPrimary,
  }) {
    return TextStyle(
      fontFamily: 'Plus Jakarta Sans',
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  static ThemeData light() {
    final base = ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: MandliColors.surfaceCanvas,
      colorScheme: const ColorScheme.light(
        primary: MandliColors.brandPrimary,
        onPrimary: Colors.white,
        secondary: MandliColors.positiveEmerald,
        onSecondary: Colors.white,
        surface: MandliColors.surfaceCard,
        onSurface: MandliColors.inkPrimary,
        error: MandliColors.dangerRed,
        outline: MandliColors.borderMuted,
      ),
    );

    TextTheme textTheme;
    try {
      textTheme = GoogleFonts.interTextTheme(base.textTheme).copyWith(
        displaySmall: GoogleFonts.plusJakartaSans(
          fontSize: 24,
          fontWeight: FontWeight.w700,
          color: MandliColors.inkPrimary,
          letterSpacing: -0.4,
        ),
        headlineSmall: GoogleFonts.plusJakartaSans(
          fontSize: 20,
          fontWeight: FontWeight.w700,
          color: MandliColors.inkPrimary,
          letterSpacing: -0.3,
        ),
        titleMedium: GoogleFonts.plusJakartaSans(
          fontSize: 16,
          fontWeight: FontWeight.w600,
          color: MandliColors.inkPrimary,
        ),
        bodyMedium: GoogleFonts.inter(
          fontSize: 14,
          color: MandliColors.inkPrimary,
        ),
        bodySmall: GoogleFonts.inter(
          fontSize: 12,
          color: MandliColors.inkSecondary,
        ),
      );
    } catch (_) {
      textTheme = base.textTheme;
    }

    return base.copyWith(
      textTheme: textTheme,
      appBarTheme: const AppBarTheme(
        backgroundColor: MandliColors.surfaceCard,
        foregroundColor: MandliColors.inkPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        surfaceTintColor: Colors.transparent,
      ),
      cardTheme: CardThemeData(
        color: MandliColors.surfaceCard,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(MandliRadii.card),
          side: const BorderSide(color: MandliColors.borderMuted, width: 1),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: MandliColors.surfaceSubtle,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(MandliRadii.control),
          borderSide: const BorderSide(color: MandliColors.borderMuted),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(MandliRadii.control),
          borderSide: const BorderSide(color: MandliColors.borderMuted),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(MandliRadii.control),
          borderSide: const BorderSide(color: MandliColors.brandPrimary, width: 1.5),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: MandliColors.brandPrimary,
          foregroundColor: Colors.white,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(MandliRadii.control),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: MandliColors.inkPrimary,
          side: const BorderSide(color: MandliColors.borderMuted),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(MandliRadii.control),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: MandliColors.borderMuted,
        thickness: 1,
        space: 1,
      ),
      navigationBarTheme: const NavigationBarThemeData(
        backgroundColor: MandliColors.surfaceCard,
        indicatorColor: MandliColors.emeraldTint,
        elevation: 0,
        height: 68,
      ),
    );
  }
}
