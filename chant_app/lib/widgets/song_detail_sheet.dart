import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

/// Bottom sheet displaying full hymn metadata, liturgical validation warnings
/// for the active Sunday, and 1-click assignment to any of the 4 Mass slots.
class SongDetailSheet extends StatelessWidget {
  const SongDetailSheet({
    super.key,
    required this.song,
    required this.dailyMass,
    required this.warnings,
    required this.onAssignToSlot,
    this.targetSlot,
  });

  final Song song;
  final DailyMass? dailyMass;
  final List<LiturgicalWarning> warnings;
  final void Function(MassSlot slot) onAssignToSlot;
  final MassSlot? targetSlot;

  static Future<void> show(
    BuildContext context, {
    required Song song,
    required DailyMass? dailyMass,
    required List<LiturgicalWarning> warnings,
    required void Function(MassSlot slot) onAssignToSlot,
    MassSlot? targetSlot,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => SongDetailSheet(
        song: song,
        dailyMass: dailyMass,
        warnings: warnings,
        onAssignToSlot: onAssignToSlot,
        targetSlot: targetSlot,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Chip(
                  label: Text('${song.bookId.shortName} ${song.songNo}번'),
                  backgroundColor: cs.primaryContainer,
                  labelStyle: TextStyle(
                    color: cs.onPrimaryContainer,
                    fontWeight: FontWeight.w700,
                  ),
                  side: BorderSide.none,
                ),
                if (song.pdfPageStart != null)
                  Chip(
                    label: Text(
                      song.pdfPageEnd != null &&
                              song.pdfPageEnd != song.pdfPageStart
                          ? 'PDF p.${song.pdfPageStart}~${song.pdfPageEnd}'
                          : 'PDF p.${song.pdfPageStart}',
                    ),
                  ),
                Chip(label: Text('가창: ${song.singability.koreanName}')),
                Chip(label: Text(song.mood.koreanName)),
              ],
            ),
            const SizedBox(height: 10),
            Text(song.title, style: tt.headlineSmall),
            if (song.subtitle != null && song.subtitle!.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  song.subtitle!,
                  style: tt.bodyMedium?.copyWith(color: cs.onSurfaceVariant),
                ),
              ),
            if (song.semanticSummary.isNotEmpty)
              Container(
                width: double.infinity,
                margin: const EdgeInsets.only(top: 10),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: cs.surfaceContainerHighest.withValues(alpha: 0.45),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '가사 핵심 요약',
                      style: tt.labelMedium?.copyWith(
                        color: cs.primary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      song.semanticSummary,
                      style: tt.bodyMedium?.copyWith(height: 1.45),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 14),

            // Liturgical validation banner for current Sunday
            if (dailyMass != null) ...[
              if (warnings.isEmpty)
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.green.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(12),
                    border:
                        Border.all(color: Colors.green.withValues(alpha: 0.4)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.check_circle_outline,
                          color: Colors.green, size: 20),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          '${dailyMass!.liturgicalTitle} (${dailyMass!.season.koreanName}) 전례 규칙 위반 사항 없음',
                          style: tt.bodyMedium?.copyWith(
                            color: Colors.green.shade800,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                )
              else
                Column(
                  children: warnings.map((w) {
                    final isError = w.severity == 'error';
                    final bg = isError
                        ? cs.errorContainer
                        : Colors.amber.withValues(alpha: 0.16);
                    final fg =
                        isError ? cs.onErrorContainer : Colors.amber.shade900;
                    return Container(
                      width: double.infinity,
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: bg,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(
                            isError
                                ? Icons.error_outline
                                : Icons.warning_amber_rounded,
                            color: fg,
                            size: 20,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              w.message,
                              style: tt.bodyMedium?.copyWith(
                                color: fg,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    );
                  }).toList(),
                ),
              const SizedBox(height: 16),
            ],

            if (song.scriptureRefs.isNotEmpty) ...[
              Text('성경 출처', style: tt.titleSmall),
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: song.scriptureRefs
                    .map((r) => Chip(
                          avatar: const Icon(Icons.menu_book_outlined, size: 16),
                          label: Text(r.display),
                        ))
                    .toList(),
              ),
              const SizedBox(height: 14),
            ],

            Text('전례 속성', style: tt.titleSmall),
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                ...song.seasons.map(
                  (s) => Chip(
                    label: Text(
                      song.seasonExclusive
                          ? '${s.koreanName} 전용'
                          : s.koreanName,
                    ),
                  ),
                ),
                if (song.hasAlleluia)
                  Chip(
                    label: const Text('알렐루야 포함 (사순 금지)'),
                    backgroundColor: cs.errorContainer,
                    labelStyle: TextStyle(color: cs.onErrorContainer),
                    side: BorderSide.none,
                  ),
                if (song.isMarian)
                  const Chip(label: Text('성모 성가')),
                ...song.themes.map((t) => Chip(label: Text('#$t'))),
              ],
            ),
            const SizedBox(height: 16),

            Text('미사 4순서 기본 적합도', style: tt.titleSmall),
            const SizedBox(height: 8),
            for (final slot in MassSlot.values) ...[
              Row(
                children: [
                  SizedBox(
                    width: 68,
                    child: Text(slot.shortLabel, style: tt.bodyMedium),
                  ),
                  Expanded(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: LinearProgressIndicator(
                        value: (song.scoreForSlot(slot) / 100.0).clamp(0.0, 1.0),
                        minHeight: 8,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  SizedBox(
                    width: 34,
                    child: Text(
                      '${song.scoreForSlot(slot)}',
                      textAlign: TextAlign.end,
                      style: tt.labelMedium,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
            ],

            const SizedBox(height: 18),
            Text('이번 주일 미사에 적용', style: tt.titleSmall),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: MassSlot.values.map((slot) {
                final isTarget = targetSlot == slot;
                if (isTarget) {
                  return FilledButton.icon(
                    onPressed: () {
                      onAssignToSlot(slot);
                      Navigator.of(context).pop();
                    },
                    icon: const Icon(Icons.check, size: 18),
                    label: Text('${slot.fullLabel}로 확정'),
                  );
                }
                return OutlinedButton(
                  onPressed: () {
                    onAssignToSlot(slot);
                    Navigator.of(context).pop();
                  },
                  child: Text('${slot.shortLabel}에 적용'),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );
  }
}
