import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

import '../state/chant_controller.dart';
import '../widgets/song_detail_sheet.dart';

/// Full catalog search & manual hymn picker with real-time liturgical rule
/// validation (FR-04).
class SearchScreen extends StatefulWidget {
  const SearchScreen({
    super.key,
    required this.controller,
    this.targetSlot,
    this.onAssignedAndReturn,
  });

  final ChantController controller;
  final MassSlot? targetSlot;
  final VoidCallback? onAssignedAndReturn;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final TextEditingController _queryCtrl = TextEditingController();
  HymnBookId? _bookFilter; // null = both books
  LiturgicalSeason? _seasonFilter;
  bool _onlyScripture = false;

  ChantController get ctrl => widget.controller;

  @override
  void dispose() {
    _queryCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;

    final books = _bookFilter == null
        ? {HymnBookId.najuno, HymnBookId.catholicHymnal}
        : {_bookFilter!};

    final results = ctrl.searchCatalog(
      _queryCtrl.text,
      books: books,
      seasonFilter: _seasonFilter,
      onlyScriptureIndexed: _onlyScripture,
      limit: 120,
    );

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 900;
        final pad = isWide ? 24.0 : 14.0;

        return Column(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(pad, 14, pad, 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (widget.targetSlot != null)
                    Container(
                      width: double.infinity,
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: cs.primaryContainer.withValues(alpha: 0.6),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Row(
                        children: [
                          Icon(Icons.ads_click,
                              size: 18, color: cs.onPrimaryContainer),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              '${widget.targetSlot!.fullLabel}에 적용할 곡을 검색해 선택하세요.',
                              style: tt.bodyMedium?.copyWith(
                                color: cs.onPrimaryContainer,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  TextField(
                    controller: _queryCtrl,
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      prefixIcon: const Icon(Icons.search),
                      hintText:
                          '성가 번호(예: 82), 제목(예: 목자), 성경 구절(예: 요한 15, 시편 23), 주제어 검색',
                      suffixIcon: _queryCtrl.text.isEmpty
                          ? null
                          : IconButton(
                              onPressed: () {
                                _queryCtrl.clear();
                                setState(() {});
                              },
                              icon: const Icon(Icons.clear),
                            ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      ChoiceChip(
                        label: const Text('전체 성가집'),
                        selected: _bookFilter == null,
                        onSelected: (_) => setState(() => _bookFilter = null),
                      ),
                      ChoiceChip(
                        label: const Text('나주노 (80~697)'),
                        selected: _bookFilter == HymnBookId.najuno,
                        onSelected: (_) =>
                            setState(() => _bookFilter = HymnBookId.najuno),
                      ),
                      ChoiceChip(
                        label: const Text('가톨릭 성가'),
                        selected: _bookFilter == HymnBookId.catholicHymnal,
                        onSelected: (_) => setState(
                          () => _bookFilter = HymnBookId.catholicHymnal,
                        ),
                      ),
                      DropdownButtonHideUnderline(
                        child: DropdownButton<LiturgicalSeason?>(
                          value: _seasonFilter,
                          isDense: true,
                          hint: const Text('전례 시기'),
                          items: [
                            const DropdownMenuItem<LiturgicalSeason?>(
                              value: null,
                              child: Text('모든 시기'),
                            ),
                            ...LiturgicalSeason.values.map(
                              (s) => DropdownMenuItem<LiturgicalSeason?>(
                                value: s,
                                child: Text(s.koreanName),
                              ),
                            ),
                          ],
                          onChanged: (v) => setState(() => _seasonFilter = v),
                        ),
                      ),
                      FilterChip(
                        label: const Text('성경색인 보유곡만'),
                        selected: _onlyScripture,
                        onSelected: (v) => setState(() => _onlyScripture = v),
                      ),
                      Text(
                        '${results.length}곡 표시',
                        style: tt.labelMedium
                            ?.copyWith(color: cs.onSurfaceVariant),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: results.isEmpty
                  ? Center(
                      child: Text(
                        '검색 조건에 해당하는 성가가 없습니다.',
                        style:
                            tt.bodyMedium?.copyWith(color: cs.onSurfaceVariant),
                      ),
                    )
                  : ListView.separated(
                      padding: EdgeInsets.fromLTRB(pad, 12, pad, 24),
                      itemCount: results.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (context, index) {
                        final song = results[index];
                        final warnings = ctrl.validateSong(
                          song,
                          slot: widget.targetSlot,
                        );
                        final hasError =
                            warnings.any((w) => w.severity == 'error');
                        final hasWarning = warnings.isNotEmpty && !hasError;

                        return Card(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(16),
                            onTap: () => SongDetailSheet.show(
                              context,
                              song: song,
                              dailyMass: ctrl.dailyMass,
                              warnings: warnings,
                              targetSlot: widget.targetSlot,
                              onAssignToSlot: (slot) {
                                ctrl.selectSongForSlot(slot, song);
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(
                                      '${slot.fullLabel}: ${song.displayLabel} 확정',
                                    ),
                                    behavior: SnackBarBehavior.floating,
                                  ),
                                );
                                widget.onAssignedAndReturn?.call();
                              },
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Container(
                                    width: 72,
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 6,
                                    ),
                                    decoration: BoxDecoration(
                                      color: song.bookId == HymnBookId.najuno
                                          ? cs.primaryContainer
                                          : cs.tertiaryContainer,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Column(
                                      children: [
                                        Text(
                                          song.bookId.shortName,
                                          style: tt.labelSmall?.copyWith(
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        Text(
                                          '${song.songNo}',
                                          style: tt.titleMedium?.copyWith(
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Expanded(
                                              child: Text(
                                                song.title,
                                                style: tt.titleMedium?.copyWith(
                                                  fontWeight: FontWeight.w700,
                                                ),
                                              ),
                                            ),
                                            if (hasError)
                                              Tooltip(
                                                message: warnings.first.message,
                                                child: Icon(
                                                  Icons.error_outline,
                                                  color: cs.error,
                                                  size: 20,
                                                ),
                                              )
                                            else if (hasWarning)
                                              Tooltip(
                                                message: warnings.first.message,
                                                child: Icon(
                                                  Icons.warning_amber_rounded,
                                                  color: Colors.amber.shade800,
                                                  size: 20,
                                                ),
                                              )
                                            else if (ctrl.dailyMass != null)
                                              const Icon(
                                                Icons.check_circle_outline,
                                                color: Colors.green,
                                                size: 19,
                                              ),
                                          ],
                                        ),
                                        if (song.scriptureRefs.isNotEmpty)
                                          Padding(
                                            padding:
                                                const EdgeInsets.only(top: 4),
                                            child: Text(
                                              '📖 ${song.scriptureRefs.map((r) => r.display).join(', ')}',
                                              style: tt.bodySmall?.copyWith(
                                                color: cs.primary,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                          ),
                                        const SizedBox(height: 6),
                                        Wrap(
                                          spacing: 6,
                                          runSpacing: 4,
                                          children: [
                                            ...song.themes
                                                .take(4)
                                                .map((t) => _TagChip('#$t')),
                                            if (song.hasAlleluia)
                                              _TagChip(
                                                '알렐루야',
                                                highlight: cs.error,
                                              ),
                                            if (song.isMarian)
                                              const _TagChip('성모'),
                                            if (song.pdfPageStart != null)
                                              _TagChip(
                                                'p.${song.pdfPageStart}',
                                              ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
            ),
          ],
        );
      },
    );
  }
}

class _TagChip extends StatelessWidget {
  const _TagChip(this.text, {this.highlight});

  final String text;
  final Color? highlight;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final color = highlight ?? cs.onSurfaceVariant;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(
        text,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
              color: color,
              fontWeight: FontWeight.w600,
            ),
      ),
    );
  }
}
