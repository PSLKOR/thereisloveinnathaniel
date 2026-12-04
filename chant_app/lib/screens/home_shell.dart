import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

import '../state/chant_controller.dart';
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
      'Chant · 주일미사 성가 선곡',
      'Chant · 성가 검색 및 전례 검증',
      'Chant · 장미사곡 (1~79번)',
      'Chant · 본당 선곡 이력',
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final useRail = constraints.maxWidth >= 840;
        final extendedRail = constraints.maxWidth >= 1180;

        return Scaffold(
          appBar: AppBar(
            title: Row(
              children: [
                Icon(Icons.music_note_rounded, color: cs.primary),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    titles[_selectedIndex],
                    overflow: TextOverflow.ellipsis,
                    style: tt.titleMedium?.copyWith(fontWeight: FontWeight.w800),
                  ),
                ),
              ],
            ),
            actions: [
              if (ctrl.repository != null)
                Padding(
                  padding: const EdgeInsets.only(right: 4),
                  child: Center(
                    child: Text(
                      '${ctrl.repository!.allSongs.length}곡 수록',
                      style: tt.labelMedium
                          ?.copyWith(color: cs.onSurfaceVariant),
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
