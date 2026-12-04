import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

import '../state/chant_controller.dart';

/// Dedicated Mass Ordinary (장미사곡 1~79 & 가톨릭 성가 미사곡) screen with
/// seasonal rules (FR-09).
class OrdinaryScreen extends StatefulWidget {
  const OrdinaryScreen({super.key, required this.controller});

  final ChantController controller;

  @override
  State<OrdinaryScreen> createState() => _OrdinaryScreenState();
}

class _OrdinaryScreenState extends State<OrdinaryScreen> {
  LiturgicalSeason? _overrideSeason;
  bool _includeCatholic = true;

  ChantController get ctrl => widget.controller;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;

    final activeSeason =
        _overrideSeason ?? ctrl.dailyMass?.season ?? LiturgicalSeason.ordinary;
    final books = _includeCatholic
        ? {HymnBookId.najuno, HymnBookId.catholicHymnal}
        : {HymnBookId.najuno};

    final recs = ctrl.ordinaryForSeason(activeSeason, books: books);
    final miscItems = ctrl.repository?.miscMassOrdinaryItems() ?? const [];

    return LayoutBuilder(
      builder: (context, constraints) {
        final pad = constraints.maxWidth >= 900 ? 24.0 : 14.0;

        return ListView(
          padding: EdgeInsets.fromLTRB(pad, 14, pad, 28),
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '전례 시기별 장미사곡 안내 (나주노 1~79번)',
                      style: tt.titleMedium?.copyWith(fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      '대림·사순 주일에는 대영광송을 자동 생략하고, 사순 시기에는 알렐루야 복음환호송을 제외하며 황영삼 사순 전용곡(53·59번)을 최우선 추천합니다.',
                      style: tt.bodySmall?.copyWith(color: cs.onSurfaceVariant),
                    ),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        for (final season in LiturgicalSeason.values)
                          ChoiceChip(
                            label: Text(season.koreanName),
                            selected: activeSeason == season,
                            onSelected: (_) =>
                                setState(() => _overrideSeason = season),
                          ),
                        FilterChip(
                          label: const Text('가톨릭 성가 미사곡 포함'),
                          selected: _includeCatholic,
                          onSelected: (v) =>
                              setState(() => _includeCatholic = v),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            for (final rec in recs) ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 4,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 3,
                                      ),
                                      decoration: BoxDecoration(
                                        color: cs.primaryContainer,
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        '${rec.set.bookId.shortName} ${rec.set.startNo}~${rec.set.endNo}',
                                        style: tt.labelMedium?.copyWith(
                                          color: cs.onPrimaryContainer,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                    ),
                                    Text(
                                      '${rec.set.composer} 미사곡',
                                      style: tt.titleMedium?.copyWith(
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  rec.liturgicalNote,
                                  style: tt.bodySmall?.copyWith(
                                    color: cs.primary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          if (ctrl.selectedOrdinaryComposer == rec.set.composer)
                            FilledButton.icon(
                              onPressed: null,
                              icon: const Icon(Icons.check, size: 17),
                              label: const Text('선택됨'),
                            )
                          else
                            FilledButton.tonal(
                              onPressed: () {
                                ctrl.selectOrdinaryComposer(rec.set.composer);
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(
                                      '이번 주일 장미사곡으로 "${rec.set.composer}"을 선택했습니다.',
                                    ),
                                    behavior: SnackBarBehavior.floating,
                                  ),
                                );
                              },
                              child: const Text('주일 미사에 선택'),
                            ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Text('사용곡 (${rec.activeItems.length}곡)',
                          style: tt.labelLarge),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: rec.activeItems
                            .map(
                              (item) => Chip(
                                label: Text('${item.songNo}. ${item.title}'),
                                visualDensity: VisualDensity.compact,
                              ),
                            )
                            .toList(),
                      ),
                      if (rec.omittedParts.isNotEmpty) ...[
                        const SizedBox(height: 10),
                        Text(
                          '전례 규칙에 따라 생략',
                          style: tt.labelLarge
                              ?.copyWith(color: cs.onSurfaceVariant),
                        ),
                        const SizedBox(height: 4),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: rec.omittedParts
                              .map(
                                (p) => Chip(
                                  label: Text(p),
                                  backgroundColor: cs.surfaceContainerHighest
                                      .withValues(alpha: 0.55),
                                  labelStyle: tt.labelSmall
                                      ?.copyWith(color: cs.onSurfaceVariant),
                                  side: BorderSide.none,
                                  visualDensity: VisualDensity.compact,
                                ),
                              )
                              .toList(),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 10),
            ],
            if (miscItems.isNotEmpty) ...[
              const SizedBox(height: 6),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '기타 장미사곡 (나주노 74~79번)',
                        style: tt.titleSmall
                            ?.copyWith(fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: miscItems
                            .map(
                              (item) => Chip(
                                label: Text('${item.songNo}. ${item.title}'),
                                visualDensity: VisualDensity.compact,
                              ),
                            )
                            .toList(),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}
