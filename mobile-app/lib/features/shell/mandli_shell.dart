import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/language_pack.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
import '../../services/update/app_update_service.dart';
import '../shared/mandli_widgets.dart';

class _NavItemDef {
  const _NavItemDef({
    required this.route,
    required this.keyName,
    required this.icon,
    required this.selectedIcon,
    required this.primary,
  });

  final String route;
  final String keyName;
  final IconData icon;
  final IconData selectedIcon;
  final bool primary;
}

const List<_NavItemDef> _navItems = [
  _NavItemDef(
    route: '/',
    keyName: 'navHome',
    icon: Icons.grid_view_outlined,
    selectedIcon: Icons.grid_view_rounded,
    primary: true,
  ),
  _NavItemDef(
    route: '/ledger',
    keyName: 'navLedger',
    icon: Icons.receipt_long_outlined,
    selectedIcon: Icons.receipt_long,
    primary: true,
  ),
  _NavItemDef(
    route: '/counter',
    keyName: 'navCounter',
    icon: Icons.mic_none_rounded,
    selectedIcon: Icons.mic_rounded,
    primary: true,
  ),
  _NavItemDef(
    route: '/udhaar',
    keyName: 'navUdhaar',
    icon: Icons.account_balance_wallet_outlined,
    selectedIcon: Icons.account_balance_wallet,
    primary: true,
  ),
  _NavItemDef(
    route: '/stock',
    keyName: 'navStock',
    icon: Icons.inventory_2_outlined,
    selectedIcon: Icons.inventory_2,
    primary: true,
  ),
  _NavItemDef(
    route: '/voice-desk',
    keyName: 'navVoice',
    icon: Icons.forum_outlined,
    selectedIcon: Icons.forum,
    primary: false,
  ),
  _NavItemDef(
    route: '/upi-alerts',
    keyName: 'navUpi',
    icon: Icons.notifications_active_outlined,
    selectedIcon: Icons.notifications_active,
    primary: false,
  ),
  _NavItemDef(
    route: '/customers',
    keyName: 'navCustomers',
    icon: Icons.people_outline,
    selectedIcon: Icons.people,
    primary: false,
  ),
  _NavItemDef(
    route: '/group-buy',
    keyName: 'navGroupBuy',
    icon: Icons.storefront_outlined,
    selectedIcon: Icons.storefront,
    primary: false,
  ),
  _NavItemDef(
    route: '/reports',
    keyName: 'navReports',
    icon: Icons.assessment_outlined,
    selectedIcon: Icons.assessment,
    primary: false,
  ),
  _NavItemDef(
    route: '/settings',
    keyName: 'navSettings',
    icon: Icons.settings_outlined,
    selectedIcon: Icons.settings,
    primary: false,
  ),
];

class MandliShell extends ConsumerStatefulWidget {
  const MandliShell({
    super.key,
    required this.currentPath,
    required this.child,
  });

  final String currentPath;
  final Widget child;

  @override
  ConsumerState<MandliShell> createState() => _MandliShellState();
}

class _MandliShellState extends ConsumerState<MandliShell> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.read(appUpdateProvider.notifier).refreshInstallPermission();
    }
  }

  @override
  Widget build(BuildContext context) {
    final ref = this.ref;
    final session = ref.watch(appSessionProvider);
    final updateState = ref.watch(appUpdateProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);
    final notifier = ref.read(appSessionProvider.notifier);

    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (session.isOnline) {
        ref.read(appUpdateProvider.notifier).ensureStartupCheck(isOnline: session.isOnline);
      }
    });

    final compactLangName = pack.nativeName.replaceAll(RegExp(r'\s*\([^)]*\)'), '').trim();

    return Directionality(
      textDirection: pack.isRtl ? TextDirection.rtl : TextDirection.ltr,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final isTablet = constraints.maxWidth >= 680;
          final isCompactPhone = constraints.maxWidth < 410;
          final primaryItems = _navItems.where((e) => e.primary).toList();
          final selectedPrimaryIdx = primaryItems
              .indexWhere((e) => e.route == widget.currentPath)
              .clamp(-1, primaryItems.length - 1);
          final selectedAllIdx = _navItems.indexWhere((e) => e.route == widget.currentPath);

          final connectionOk = session.isOnline && session.backendConnected;
          final connectionLabel = !session.isOnline
              ? pack.tr('offlineLocal')
              : (!session.backendConnected ? 'Sync...' : pack.tr('online'));

          return Scaffold(
            backgroundColor: MandliColors.surfaceCanvas,
            appBar: AppBar(
              titleSpacing: isCompactPhone ? 4 : 12,
              title: Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(8),
                    child: Image.asset(
                      'assets/branding/mandli-store-icon.png',
                      width: 30,
                      height: 30,
                      fit: BoxFit.cover,
                      excludeFromSemantics: true,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text(
                          'Mandli',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            letterSpacing: -0.2,
                          ),
                        ),
                        Text(
                          pack.tr('appTagline'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 10.5,
                            color: MandliColors.inkSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              actions: [
                if (session.pendingSyncCount > 0)
                  Padding(
                    padding: const EdgeInsets.only(right: 4),
                    child: ActionChip(
                      avatar: const Icon(Icons.sync, size: 14, color: MandliColors.creditTerracotta),
                      label: Text(
                        '${session.pendingSyncCount}',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: MandliColors.creditTerracotta,
                        ),
                      ),
                      backgroundColor: MandliColors.creditTint,
                      side: BorderSide.none,
                      visualDensity: VisualDensity.compact,
                      onPressed: () => notifier.syncOfflineQueue(),
                    ),
                  )
                else
                  Padding(
                    padding: const EdgeInsets.only(right: 4),
                    child: GestureDetector(
                      onTap: !connectionOk ? () => notifier.loadShopMetadata() : null,
                      child: StatusChipBadge(
                        label: connectionLabel,
                        background: connectionOk
                            ? MandliColors.emeraldTint
                            : MandliColors.creditTint,
                        foreground: connectionOk
                            ? MandliColors.positiveEmerald
                            : MandliColors.creditTerracotta,
                        icon: !session.isOnline
                            ? Icons.cloud_off
                            : (!session.backendConnected
                                ? Icons.sync_problem_outlined
                                : Icons.cloud_done_outlined),
                      ),
                    ),
                  ),
                TextButton.icon(
                  style: TextButton.styleFrom(
                    padding: EdgeInsets.symmetric(horizontal: isCompactPhone ? 6 : 10, vertical: 6),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  onPressed: () => LanguagePickerModal.show(context),
                  icon: const Icon(Icons.translate, size: 16),
                  label: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: isCompactPhone ? 68 : 130),
                    child: Text(
                      compactLangName.isNotEmpty ? compactLangName : pack.nativeName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                  ),
                ),
                const SizedBox(width: 4),
              ],
              bottom: PreferredSize(
                preferredSize: const Size.fromHeight(44),
                child: _IntentionGuideStrip(pack: pack),
              ),
            ),
            drawer: isTablet
                ? null
                : _MobileStoreDrawer(
                    pack: pack,
                    currentPath: widget.currentPath,
                  ),
            body: Column(
              children: [
                if (AppUpdateNotifier.supportsAndroidUpdater && updateState.shouldShowStartupBanner)
                  _InAppUpdateBanner(
                    state: updateState,
                    uiLocale: session.uiLocale,
                  ),
                Expanded(
                  child: Row(
                    children: [
                      if (isTablet)
                        Container(
                          decoration: const BoxDecoration(
                            color: MandliColors.surfaceCard,
                            border: Border(
                              right: BorderSide(color: MandliColors.borderMuted),
                            ),
                          ),
                          child: SingleChildScrollView(
                            child: ConstrainedBox(
                              constraints: BoxConstraints(minHeight: constraints.maxHeight - 100),
                              child: IntrinsicHeight(
                                child: NavigationRail(
                                  backgroundColor: MandliColors.surfaceCard,
                                  selectedIndex: selectedAllIdx >= 0 ? selectedAllIdx : 0,
                                  labelType: NavigationRailLabelType.all,
                                  indicatorColor: MandliColors.emeraldTint,
                                  selectedIconTheme:
                                      const IconThemeData(color: MandliColors.brandPrimary),
                                  selectedLabelTextStyle: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: MandliColors.brandPrimary,
                                  ),
                                  unselectedLabelTextStyle: const TextStyle(
                                    fontSize: 11,
                                    color: MandliColors.inkSecondary,
                                  ),
                                  onDestinationSelected: (idx) => context.go(_navItems[idx].route),
                                  destinations: _navItems
                                      .map(
                                        (item) => NavigationRailDestination(
                                          icon: Icon(item.icon, size: 20),
                                          selectedIcon: Icon(item.selectedIcon, size: 20),
                                          label: Text(pack.tr(item.keyName)),
                                        ),
                                      )
                                      .toList(),
                                ),
                              ),
                            ),
                          ),
                        ),
                      Expanded(
                        child: Align(
                          alignment: Alignment.topCenter,
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 960),
                            child: widget.child,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            bottomNavigationBar: isTablet
                ? null
                : Container(
                    decoration: const BoxDecoration(
                      color: MandliColors.surfaceCard,
                      border: Border(top: BorderSide(color: MandliColors.borderMuted)),
                    ),
                    child: SafeArea(
                      top: false,
                      child: NavigationBarTheme(
                        data: NavigationBarThemeData(
                          height: 68,
                          backgroundColor: MandliColors.surfaceCard,
                          indicatorColor: MandliColors.emeraldTint,
                          labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
                          labelTextStyle: WidgetStateProperty.resolveWith((states) {
                            final selected = states.contains(WidgetState.selected);
                            return TextStyle(
                              fontSize: 10.5,
                              height: 1.1,
                              overflow: TextOverflow.ellipsis,
                              fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                              color: selected
                                  ? MandliColors.brandPrimary
                                  : MandliColors.inkSecondary,
                            );
                          }),
                        ),
                        child: NavigationBar(
                          selectedIndex: selectedPrimaryIdx >= 0 ? selectedPrimaryIdx : 0,
                          onDestinationSelected: (idx) => context.go(primaryItems[idx].route),
                          destinations: primaryItems.map((item) {
                            final isMic = item.route == '/counter';
                            return NavigationDestination(
                              icon: isMic
                                  ? Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 10, vertical: 5),
                                      decoration: BoxDecoration(
                                        color: MandliColors.brandPrimary,
                                        borderRadius: BorderRadius.circular(10),
                                      ),
                                      child: const Icon(Icons.mic_rounded,
                                          color: Colors.white, size: 18),
                                    )
                                  : Icon(item.icon, size: 21),
                              selectedIcon: isMic
                                  ? Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 10, vertical: 5),
                                      decoration: BoxDecoration(
                                        color: MandliColors.positiveEmerald,
                                        borderRadius: BorderRadius.circular(10),
                                      ),
                                      child: const Icon(Icons.mic_rounded,
                                          color: Colors.white, size: 18),
                                    )
                                  : Icon(item.selectedIcon,
                                      size: 21, color: MandliColors.brandPrimary),
                              label: isMic
                                  ? (compactLabel(pack.tr(item.keyName)))
                                  : pack.tr(item.keyName),
                            );
                          }).toList(),
                        ),
                      ),
                    ),
                  ),
          );
        },
      ),
    );
  }

  static String compactLabel(String raw) {
    if (raw == 'Voice Counter') return 'Counter';
    return raw;
  }
}

class _InAppUpdateBanner extends ConsumerWidget {
  const _InAppUpdateBanner({
    required this.state,
    required this.uiLocale,
  });

  final AppUpdateState state;
  final String uiLocale;

  String _pick(String en, String hi, String te) {
    if (uiLocale.startsWith('te')) return te;
    if (uiLocale.startsWith('hi')) return hi;
    return en;
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notifier = ref.read(appUpdateProvider.notifier);
    final rel = state.latestRelease;
    final ver = rel?.version.displayLabel ?? '';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: const BoxDecoration(
        color: MandliColors.emeraldTint,
        border: Border(bottom: BorderSide(color: MandliColors.borderMuted)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.system_update, size: 18, color: MandliColors.brandPrimary),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  state.phase == UpdatePhase.downloading
                      ? _pick(
                          'Downloading update ${(state.downloadProgress * 100).round()}%...',
                          'अपडेट डाउनलोड हो रहा है ${(state.downloadProgress * 100).round()}%...',
                          'అప్డేట్ డౌన్‌లోడ్ అవుతోంది ${(state.downloadProgress * 100).round()}%...',
                        )
                      : state.phase == UpdatePhase.needsPermission
                          ? _pick(
                              'Allow Mandli to install APK updates in Android settings.',
                              'अपडेट इंस्टॉल करने के लिए सेटिंग से अनुमति दें।',
                              'అప్డేట్ ఇన్‌స్టాల్ చేయడానికి సెట్టింగ్స్‌లో అనుమతి ఇవ్వండి.',
                            )
                          : state.phase == UpdatePhase.readyToInstall
                              ? _pick(
                                  'Update $ver ready to install',
                                  'अपडेट $ver इंस्टॉल के लिए तैयार है',
                                  'అప్డేట్ $ver ఇన్‌స్టాల్ చేయడానికి సిద్ధం',
                                )
                              : _pick(
                                  'New Mandli update v$ver available',
                                  'नया मंडली अपडेट v$ver उपलब्ध है',
                                  'కొత్త మండ్లీ అప్డేట్ v$ver సిద్ధంగా ఉంది',
                                ),
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: MandliColors.brandPrimary,
                  ),
                ),
              ),
              if (state.phase == UpdatePhase.available)
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    minimumSize: Size.zero,
                  ),
                  onPressed: () => notifier.downloadAndInstall(),
                  child: Text(
                    _pick('Update', 'अपडेट करें', 'అప్డేట్'),
                    style: const TextStyle(fontSize: 12),
                  ),
                )
              else if (state.phase == UpdatePhase.needsPermission)
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    minimumSize: Size.zero,
                  ),
                  onPressed: () => notifier.openPermissionSettings(),
                  child: Text(
                    _pick('Allow', 'अनुमति दें', 'అనుమతి'),
                    style: const TextStyle(fontSize: 12),
                  ),
                )
              else if (state.phase == UpdatePhase.readyToInstall)
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    minimumSize: Size.zero,
                  ),
                  onPressed: () => notifier.installDownloadedApk(),
                  child: Text(
                    _pick('Install', 'इंस्टॉल', 'ఇన్‌స్టాల్'),
                    style: const TextStyle(fontSize: 12),
                  ),
                ),
              if (state.phase != UpdatePhase.downloading)
                IconButton(
                  visualDensity: VisualDensity.compact,
                  icon: const Icon(Icons.close, size: 17, color: MandliColors.inkSecondary),
                  onPressed: () => notifier.dismissBanner(),
                ),
            ],
          ),
          if (state.phase == UpdatePhase.downloading) ...[
            const SizedBox(height: 6),
            LinearProgressIndicator(
              value: state.downloadProgress > 0 ? state.downloadProgress : null,
              color: MandliColors.positiveEmerald,
              backgroundColor: MandliColors.surfaceCard,
            ),
          ],
        ],
      ),
    );
  }
}

class _IntentionGuideStrip extends ConsumerWidget {
  const _IntentionGuideStrip({required this.pack});

  final LanguagePack pack;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(appSessionProvider);
    final notifier = ref.read(appSessionProvider.notifier);
    final intention = session.currentIntention;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
      decoration: const BoxDecoration(
        color: MandliColors.surfaceSubtle,
        border: Border(
          top: BorderSide(color: MandliColors.borderMuted),
          bottom: BorderSide(color: MandliColors.borderMuted),
        ),
      ),
      child: Row(
        children: [
          Icon(
            session.isIntentionSpeaking ? Icons.graphic_eq : Icons.volume_up_outlined,
            size: 16,
            color: session.isIntentionSpeaking
                ? MandliColors.positiveEmerald
                : MandliColors.brandPrimary,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: InkWell(
              onTap: notifier.replayIntention,
              child: Text(
                intention?.displayText ?? pack.tr('tapToHear'),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  color: MandliColors.inkPrimary,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ),
          const SizedBox(width: 6),
          InkWell(
            onTap: notifier.toggleAutoVoice,
            borderRadius: BorderRadius.circular(6),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: session.autoVoiceEnabled
                    ? MandliColors.brandPrimary
                    : MandliColors.surfaceCard,
                borderRadius: BorderRadius.circular(6),
                border: Border.all(
                  color: session.autoVoiceEnabled
                      ? MandliColors.brandPrimary
                      : MandliColors.borderStrong,
                ),
              ),
              child: Text(
                session.autoVoiceEnabled
                    ? pack.tr('autoVoiceGuideOn')
                    : pack.tr('autoVoiceGuideOff'),
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w600,
                  color: session.autoVoiceEnabled ? Colors.white : MandliColors.inkSecondary,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MobileStoreDrawer extends StatelessWidget {
  const _MobileStoreDrawer({
    required this.pack,
    required this.currentPath,
  });

  final LanguagePack pack;
  final String currentPath;

  @override
  Widget build(BuildContext context) {
    final secondaryItems = _navItems.where((e) => !e.primary).toList();
    return Drawer(
      backgroundColor: MandliColors.surfaceCard,
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.symmetric(vertical: 12),
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Text(
                pack.tr('allSections'),
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
            const Divider(),
            ..._navItems.take(5).map((item) => _drawerTile(context, item)),
            const Divider(),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
              child: Text(
                pack.tr('moreModules'),
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ),
            ...secondaryItems.map((item) => _drawerTile(context, item)),
          ],
        ),
      ),
    );
  }

  Widget _drawerTile(BuildContext context, _NavItemDef item) {
    final active = item.route == currentPath;
    return ListTile(
      selected: active,
      selectedTileColor: MandliColors.emeraldTint,
      selectedColor: MandliColors.brandPrimary,
      leading: Icon(active ? item.selectedIcon : item.icon),
      title: Text(pack.tr(item.keyName)),
      onTap: () {
        Navigator.of(context).pop();
        context.go(item.route);
      },
    );
  }
}
