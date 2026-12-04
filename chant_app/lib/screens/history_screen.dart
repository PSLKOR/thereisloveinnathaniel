import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../state/chant_controller.dart';

/// Parish Sunday selection history & N-week deduplication manager (FR-06).
class HistoryScreen extends StatelessWidget {
  const HistoryScreen({super.key, required this.controller});

  final ChantController controller;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    final records = controller.history;

    return LayoutBuilder(
      builder: (context, constraints) {
        final pad = constraints.maxWidth >= 900 ? 24.0 : 14.0;

        return ListView(
          padding: EdgeInsets.fromLTRB(pad, 14, pad, 28),
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.history_toggle_off, color: cs.primary),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            '최근 선곡 중복 방지 설정',
                            style: tt.titleMedium
                                ?.copyWith(fontWeight: FontWeight.w800),
                          ),
                        ),
                        Text(
                          controller.excludeWeeks == 0
                              ? '사용 안 함'
                              : '최근 ${controller.excludeWeeks}주 제외',
                          style: tt.titleSmall?.copyWith(
                            color: cs.primary,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ],
                    ),
                    Slider(
                      value: controller.excludeWeeks.toDouble(),
                      min: 0,
                      max: 12,
                      divisions: 12,
                      label: controller.excludeWeeks == 0
                          ? '꺼짐'
                          : '${controller.excludeWeeks}주',
                      onChanged: (v) => controller.setExcludeWeeks(v.round()),
                    ),
                    Text(
                      '현재 선택된 주일 기준으로 최근 이력 ${controller.recentUids.length}곡이 자동 제외 대상으로 관리되고 있습니다.',
                      style: tt.bodySmall?.copyWith(color: cs.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            if (records.isEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 24,
                    vertical: 42,
                  ),
                  child: Column(
                    children: [
                      Icon(
                        Icons.bookmarks_outlined,
                        size: 44,
                        color: cs.onSurfaceVariant,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        '저장된 본당 선곡 이력이 아직 없습니다.',
                        style: tt.titleSmall,
                      ),
                      const SizedBox(height: 6),
                      Text(
                        '[주일 선곡] 화면 하단의 [이력 저장] 버튼을 누르면 확정된 4곡이 이곳에 기록되고, 다음 주 선곡 시 최근 중복 방지에 자동 반영됩니다.',
                        textAlign: TextAlign.center,
                        style:
                            tt.bodySmall?.copyWith(color: cs.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
              )
            else
              for (final rec in records) ...[
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 9,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: cs.primaryContainer,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                rec.formattedDate,
                                style: tt.labelMedium?.copyWith(
                                  color: cs.onPrimaryContainer,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                rec.liturgicalTitle,
                                style: tt.titleMedium
                                    ?.copyWith(fontWeight: FontWeight.w700),
                              ),
                            ),
                            IconButton(
                              tooltip: '카톡 공유 형식으로 복사',
                              onPressed: () async {
                                final text =
                                    controller.formatHistoryRecordKakao(rec);
                                await Clipboard.setData(
                                  ClipboardData(text: text),
                                );
                                if (!context.mounted) return;
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text('이력 성가표를 클립보드에 복사했습니다.'),
                                    behavior: SnackBarBehavior.floating,
                                  ),
                                );
                              },
                              icon: const Icon(Icons.copy, size: 19),
                            ),
                            IconButton(
                              tooltip: '이력 삭제',
                              onPressed: () async {
                                final ok = await showDialog<bool>(
                                  context: context,
                                  builder: (ctx) => AlertDialog(
                                    title: const Text('이력 삭제'),
                                    content: Text(
                                      '${rec.formattedDate} (${rec.liturgicalTitle}) 선곡 이력을 삭제할까요?',
                                    ),
                                    actions: [
                                      TextButton(
                                        onPressed: () =>
                                            Navigator.of(ctx).pop(false),
                                        child: const Text('취소'),
                                      ),
                                      FilledButton(
                                        onPressed: () =>
                                            Navigator.of(ctx).pop(true),
                                        child: const Text('삭제'),
                                      ),
                                    ],
                                  ),
                                );
                                if (ok == true) {
                                  await controller
                                      .deleteHistoryRecord(rec.formattedDate);
                                }
                              },
                              icon: Icon(
                                Icons.delete_outline,
                                size: 20,
                                color: cs.error,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: MassSlot.values.map((slot) {
                            final uid = rec.selectedSongUids[slot];
                            final song = uid != null
                                ? controller.findSongByUid(uid)
                                : null;
                            final display = song != null
                                ? song.displayLabel
                                : (uid ?? '-');
                            return Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 6,
                              ),
                              decoration: BoxDecoration(
                                color: cs.surfaceContainerHighest
                                    .withValues(alpha: 0.45),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                '${slot.shortLabel}: $display',
                                style: tt.bodySmall
                                    ?.copyWith(fontWeight: FontWeight.w600),
                              ),
                            );
                          }).toList(),
                        ),
                        if (rec.massOrdinaryComposer != null &&
                            rec.massOrdinaryComposer!.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 8),
                            child: Text(
                              '🎵 장미사곡: ${rec.massOrdinaryComposer}',
                              style: tt.bodySmall?.copyWith(color: cs.primary),
                            ),
                          ),
                        if (rec.note.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(
                              '📝 ${rec.note}',
                              style: tt.bodySmall
                                  ?.copyWith(color: cs.onSurfaceVariant),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 10),
              ],
          ],
        );
      },
    );
  }
}
