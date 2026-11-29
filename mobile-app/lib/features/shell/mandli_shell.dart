import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/language_pack.dart';
import '../../core/providers/app_providers.dart';
import '../../core/theme/mandli_theme.dart';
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

class MandliShell extends ConsumerWidget {
  const MandliShell({
    super.key,
    required this.currentPath,
    required this.child,
  });

  final String currentPath;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(appSessionProvider);
    final repo = ref.watch(languageRepoProvider);
    final pack = repo.packFor(session.uiLocale);
    final notifier = ref.read(appSessionProvider.notifier);

    return Directionality(
      textDirection: pack.isRtl ? TextDirection.rtl : TextDirection.ltr,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final isTablet = constraints.maxWidth >= 680;
          final primaryItems = _navItems.where((e) => e.primary).toList();
          final selectedPrimaryIdx = primaryItems
              .indexWhere((e) => e.route == currentPath)
              .clamp(-1, primaryItems.length - 1);
          final selectedAllIdx = _navItems.indexWhere((e) => e.route == currentPath);

          return Scaffold(
            backgroundColor: MandliColors.surfaceCanvas,
            appBar: AppBar(
              titleSpacing: 16,
              title: Row(
                children: [
                  Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(
                      color: MandliColors.brandPrimary,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: const Icon(Icons.record_voice_over, color: Colors.white, size: 18),
                  ),
                  const SizedBox(width: 10),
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
                            fontSize: 11,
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
                    padding: const EdgeInsets.only(right: 6),
                    child: ActionChip(
                      avatar: const Icon(Icons.sync, size: 15, color: MandliColors.creditTerracotta),
                      label: Text(
                        '${session.pendingSyncCount} ${pack.tr('pendingSync')}',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: MandliColors.creditTerracotta,
                        ),
                      ),
                      backgroundColor: MandliColors.creditTint,
                      side: BorderSide.none,
                      onPressed: () => notifier.syncOfflineQueue(),
                    ),
                  )
                else
                  Padding(
                    padding: const EdgeInsets.only(right: 4),
                    child: StatusChipBadge(
                      label: session.isOnline
                          ? pack.tr('online')
                          : pack.tr('offlineLocal'),
                      background: session.isOnline
                          ? MandliColors.emeraldTint
                          : MandliColors.creditTint,
                      foreground: session.isOnline
                          ? MandliColors.positiveEmerald
                          : MandliColors.creditTerracotta,
                      icon: session.isOnline ? Icons.cloud_done_outlined : Icons.cloud_off,
                    ),
                  ),
                TextButton.icon(
                  onPressed: () => LanguagePickerModal.show(context),
                  icon: const Icon(Icons.translate, size: 17),
                  label: Text(
                    pack.nativeName,
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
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
                    currentPath: currentPath,
                  ),
            body: Row(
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
                Expanded(child: child),
              ],
            ),
            bottomNavigationBar: isTablet
                ? null
                : Container(
                    decoration: const BoxDecoration(
                      border: Border(top: BorderSide(color: MandliColors.borderMuted)),
                    ),
                    child: NavigationBar(
                      selectedIndex: selectedPrimaryIdx >= 0 ? selectedPrimaryIdx : 0,
                      onDestinationSelected: (idx) => context.go(primaryItems[idx].route),
                      destinations: primaryItems.map((item) {
                        final isMic = item.route == '/counter';
                        return NavigationDestination(
                          icon: isMic
                              ? Container(
                                  padding: const EdgeInsets.all(6),
                                  decoration: BoxDecoration(
                                    color: MandliColors.brandPrimary,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: const Icon(Icons.mic_rounded, color: Colors.white, size: 20),
                                )
                              : Icon(item.icon),
                          selectedIcon: isMic
                              ? Container(
                                  padding: const EdgeInsets.all(6),
                                  decoration: BoxDecoration(
                                    color: MandliColors.positiveEmerald,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: const Icon(Icons.mic_rounded, color: Colors.white, size: 20),
                                )
                              : Icon(item.selectedIcon, color: MandliColors.brandPrimary),
                          label: pack.tr(item.keyName),
                        );
                      }).toList(),
                    ),
                  ),
          );
        },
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
