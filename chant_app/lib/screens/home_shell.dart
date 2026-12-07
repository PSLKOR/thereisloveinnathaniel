import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

import '../services/external_nav.dart';
import '../state/chant_controller.dart';
import '../theme/liturgical_theme.dart';
import 'history_screen.dart';
import 'ordinary_screen.dart';
import 'recommend_screen.dart';
import 'search_screen.dart';

/// Responsive shell adapting between Windows Desktop (`NavigationRail`) and
/// iOS / Android Mobile (`NavigationBar`).
class HomeShell extends StatefulWidget {
  const HomeShell({
    super.key,
    required this.controller,
    required this.themeMode,
    required this.onToggleThemeMode,
  });

  final ChantController controller;
  final ThemeMode themeMode;
  final VoidCallback onToggleThemeMode;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _selectedIndex = 0;
  MassSlot? _searchTargetSlot;

  ChantController get ctrl => widget.controller;

  void _openSearchForSlot(MassSlot slot) {
    setState(() {
      _searchTargetSlot = slot;
      _selectedIndex = 1;
    });
  }

  void _onDestinationSelected(int index) {
    setState(() {
      _selectedIndex = index;
      if (index != 1) {
        _searchTargetSlot = null;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;

    if (ctrl.isInitializing) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircularProgressIndicator(),
              const SizedBox(height: 16),
              Text(
                '『나는 주님께 노래하리라』 697곡 카탈로그를 불러오는 중...',
                style: tt.bodyMedium,
              ),
            ],
          ),
        ),
      );
    }

    if (ctrl.initError != null) {
      return Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.error_outline, size: 48, color: cs.error),
                const SizedBox(height: 12),
                Text(ctrl.initError!, textAlign: TextAlign.center),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: ctrl.initialize,
                  child: const Text('다시 시도'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final body = switch (_selectedIndex) {
      0 => RecommendScreen(
          controller: ctrl,
          onOpenSearchForSlot: _openSearchForSlot,
        ),
      1 => SearchScreen(
          controller: ctrl,
          targetSlot: _searchTargetSlot,
          onAssignedAndReturn: () {
            if (_searchTargetSlot != null) {
              setState(() {
                _searchTargetSlot = null;
                _selectedIndex = 0;
              });
            }
          },
        ),
      2 => OrdinaryScreen(controller: ctrl),
      _ => HistoryScreen(controller: ctrl),
    };

    const titles = [
      '주일미사 성가 선곡',
      '성가 검색 · 전례 검증',
      '장미사곡 (1~79번)',
      '본당 선곡 이력',
    ];

    final isDark = Theme.of(context).brightness == Brightness.dark;

    return LayoutBuilder(
      builder: (context, constraints) {
        final useRail = constraints.maxWidth >= 840;
        final extendedRail = constraints.maxWidth >= 1180;

        return Scaffold(
          appBar: AppBar(
            toolbarHeight: 64,
            title: Row(
              children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [Color(0xFF4B735B), Color(0xFF345441)],
                    ),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: LiturgicalTheme.brandGold.withValues(alpha: 0.55),
                    ),
                  ),
                  alignment: Alignment.center,
                  child: const Text(
                    '✝',
                    style: TextStyle(
                      color: Color(0xFFF8E9C8),
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                      height: 1,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Flexible(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        useRail ? '동광성당 나타나엘 청년회' : titles[_selectedIndex],
                        overflow: TextOverflow.ellipsis,
                        style: tt.titleMedium?.copyWith(
                          fontFamily: 'Gowun Batang',
                          fontWeight: FontWeight.w700,
                          color: isDark
                              ? const Color(0xFFF4F1EA)
                              : LiturgicalTheme.brandOliveDeep,
                        ),
                      ),
                      if (useRail)
                        Text(
                          '${titles[_selectedIndex]} · 나는 주님께 노래하리라',
                          overflow: TextOverflow.ellipsis,
                          style: tt.labelSmall?.copyWith(
                            color: cs.onSurfaceVariant,
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            actions: [
              if (useRail)
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: OutlinedButton.icon(
                    onPressed: () => ExternalNav.openRelative('ppt/'),
                    style: OutlinedButton.styleFrom(
                      backgroundColor: isDark
                          ? const Color(0xFF262D24)
                          : LiturgicalTheme.brandGoldSoft,
                      foregroundColor: isDark
                          ? const Color(0xFFE4C481)
                          : const Color(0xFF7C5617),
                      side: BorderSide(
                        color: LiturgicalTheme.brandGold.withValues(alpha: 0.55),
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                    ),
                    icon: const Icon(Icons.slideshow_outlined, size: 16),
                    label: const Text('미사 PPT 스튜디오'),
                  ),
                )
              else
                IconButton(
                  tooltip: '미사 PPT 스튜디오로 이동',
                  onPressed: () => ExternalNav.openRelative('ppt/'),
                  icon: const Icon(Icons.slideshow_outlined),
                ),
              if (useRail && ctrl.repository != null)
                Padding(
                  padding: const EdgeInsets.only(right: 4),
                  child: Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: isDark
                            ? const Color(0xFF232C27)
                            : LiturgicalTheme.softSand,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        '${ctrl.repository!.allSongs.length}곡 수록',
                        style: tt.labelSmall?.copyWith(
                          color: cs.onSurfaceVariant,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
              IconButton(
                tooltip: widget.themeMode == ThemeMode.dark
                    ? '라이트 모드로 전환'
                    : '다크 모드로 전환',
                onPressed: widget.onToggleThemeMode,
                icon: Icon(
                  widget.themeMode == ThemeMode.dark
                      ? Icons.light_mode_outlined
                      : Icons.dark_mode_outlined,
                ),
              ),
              const SizedBox(width: 6),
            ],
          ),
          body: useRail
              ? Row(
                  children: [
                    NavigationRail(
                      extended: extendedRail,
                      selectedIndex: _selectedIndex,
                      onDestinationSelected: _onDestinationSelected,
                      labelType: extendedRail
                          ? NavigationRailLabelType.none
                          : NavigationRailLabelType.all,
                      destinations: const [
                        NavigationRailDestination(
                          icon: Icon(Icons.auto_awesome_outlined),
                          selectedIcon: Icon(Icons.auto_awesome),
                          label: Text('주일 선곡'),
                        ),
                        NavigationRailDestination(
                          icon: Icon(Icons.search_outlined),
                          selectedIcon: Icon(Icons.search),
                          label: Text('성가 검색'),
                        ),
                        NavigationRailDestination(
                          icon: Icon(Icons.library_music_outlined),
                          selectedIcon: Icon(Icons.library_music),
                          label: Text('장미사곡'),
                        ),
                        NavigationRailDestination(
                          icon: Icon(Icons.history_outlined),
                          selectedIcon: Icon(Icons.history),
                          label: Text('선곡 이력'),
                        ),
                      ],
                    ),
                    const VerticalDivider(width: 1),
                    Expanded(child: body),
                  ],
                )
              : body,
          bottomNavigationBar: useRail
              ? null
              : NavigationBar(
                  selectedIndex: _selectedIndex,
                  onDestinationSelected: _onDestinationSelected,
                  destinations: const [
                    NavigationDestination(
                      icon: Icon(Icons.auto_awesome_outlined),
                      selectedIcon: Icon(Icons.auto_awesome),
                      label: '주일 선곡',
                    ),
                    NavigationDestination(
                      icon: Icon(Icons.search_outlined),
                      selectedIcon: Icon(Icons.search),
                      label: '성가 검색',
                    ),
                    NavigationDestination(
                      icon: Icon(Icons.library_music_outlined),
                      selectedIcon: Icon(Icons.library_music),
                      label: '장미사곡',
                    ),
                    NavigationDestination(
                      icon: Icon(Icons.history_outlined),
                      selectedIcon: Icon(Icons.history),
                      label: '이력',
                    ),
                  ],
                ),
        );
      },
    );
  }
}
