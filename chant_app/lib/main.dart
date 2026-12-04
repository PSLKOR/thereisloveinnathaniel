import 'package:material_ui/material_ui.dart';

import 'screens/home_shell.dart';
import 'state/chant_controller.dart';
import 'theme/liturgical_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ChantApp());
}

/// Root Flutter application supporting Windows, iOS, and Android.
class ChantApp extends StatefulWidget {
  const ChantApp({
    super.key,
    this.controller,
  });

  /// Optional controller injection for widget tests.
  final ChantController? controller;

  @override
  State<ChantApp> createState() => _ChantAppState();
}

class _ChantAppState extends State<ChantApp> {
  late final ChantController _controller;
  late final bool _ownsController;
  ThemeMode _themeMode = ThemeMode.light;

  @override
  void initState() {
    super.initState();
    _ownsController = widget.controller == null;
    _controller = widget.controller ?? ChantController();
    if (_controller.isInitializing) {
      _controller.initialize();
    }
  }

  @override
  void dispose() {
    if (_ownsController) {
      _controller.dispose();
    }
    super.dispose();
  }

  void _toggleThemeMode() {
    setState(() {
      _themeMode =
          _themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _controller,
      builder: (context, _) {
        final liturgicalColor = _controller.currentLiturgicalColor;
        return MaterialApp(
          title: 'Chant — 주일미사 성가 선곡',
          debugShowCheckedModeBanner: false,
          locale: const Locale('ko', 'KR'),
          supportedLocales: const [
            Locale('ko', 'KR'),
            Locale('en', 'US'),
          ],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          themeMode: _themeMode,
          theme: LiturgicalTheme.buildTheme(
            liturgicalColor: liturgicalColor,
            brightness: Brightness.light,
          ),
          darkTheme: LiturgicalTheme.buildTheme(
            liturgicalColor: liturgicalColor,
            brightness: Brightness.dark,
          ),
          home: HomeShell(
            controller: _controller,
            themeMode: _themeMode,
            onToggleThemeMode: _toggleThemeMode,
          ),
        );
      },
    );
  }
}
