import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

import '../features/customers/customers_screen.dart';
import '../features/group_buy/group_buy_screen.dart';
import '../features/home/home_dashboard_screen.dart';
import '../features/inventory/stock_screen.dart';
import '../features/ledger/ledger_screen.dart';
import '../features/payments/upi_alerts_screen.dart';
import '../features/reports/reports_screen.dart';
import '../features/settings/settings_screen.dart';
import '../features/shell/mandli_shell.dart';
import '../features/udhaar/udhaar_screen.dart';
import '../features/voice_counter/voice_counter_screen.dart';
import '../features/voice_desk/voice_desk_screen.dart';

final GlobalKey<NavigatorState> _rootNavigatorKey = GlobalKey<NavigatorState>();
final GlobalKey<NavigatorState> _shellNavigatorKey = GlobalKey<NavigatorState>();

GoRouter buildMandliRouter() {
  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/',
    routes: [
      ShellRoute(
        navigatorKey: _shellNavigatorKey,
        builder: (context, state, child) {
          return MandliShell(
            currentPath: state.uri.path,
            child: child,
          );
        },
        routes: [
          GoRoute(
            path: '/',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: HomeDashboardScreen()),
          ),
          GoRoute(
            path: '/counter',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: VoiceCounterScreen()),
          ),
          GoRoute(
            path: '/ledger',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: LedgerScreen()),
          ),
          GoRoute(
            path: '/udhaar',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: UdhaarScreen()),
          ),
          GoRoute(
            path: '/stock',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: StockScreen()),
          ),
          GoRoute(
            path: '/voice-desk',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: VoiceDeskScreen()),
          ),
          GoRoute(
            path: '/upi-alerts',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: UpiAlertsScreen()),
          ),
          GoRoute(
            path: '/customers',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: CustomersScreen()),
          ),
          GoRoute(
            path: '/group-buy',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: GroupBuyScreen()),
          ),
          GoRoute(
            path: '/reports',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: ReportsScreen()),
          ),
          GoRoute(
            path: '/settings',
            pageBuilder: (context, state) =>
                const NoTransitionPage(child: SettingsScreen()),
          ),
        ],
      ),
    ],
  );
}
