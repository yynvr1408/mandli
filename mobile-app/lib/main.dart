import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'core/i18n/language_pack.dart';
import 'core/providers/app_providers.dart';
import 'core/theme/mandli_theme.dart';
import 'router/app_router.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final results = await Future.wait([
    SharedPreferences.getInstance(),
    LanguageRepository.loadFromAssets(),
  ]);

  final prefs = results[0] as SharedPreferences;
  final languageRepo = results[1] as LanguageRepository;

  runApp(
    ProviderScope(
      overrides: [
        appBootstrapProvider.overrideWithValue(
          AppBootstrap(prefs: prefs, languageRepo: languageRepo),
        ),
      ],
      child: const MandliApp(),
    ),
  );
}

class MandliApp extends StatefulWidget {
  const MandliApp({super.key});

  @override
  State<MandliApp> createState() => _MandliAppState();
}

class _MandliAppState extends State<MandliApp> {
  late final _router = buildMandliRouter();

  @override
  void dispose() {
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Mandli',
      debugShowCheckedModeBanner: false,
      theme: MandliTheme.light(),
      routerConfig: _router,
    );
  }
}
