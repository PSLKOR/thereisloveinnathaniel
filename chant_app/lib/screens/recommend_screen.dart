import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../state/chant_controller.dart';
import '../theme/liturgical_theme.dart';
import '../widgets/export_sheet.dart';
import '../widgets/manual_mass_dialog.dart';
import '../widgets/slot_books_dialog.dart';
import '../widgets/song_detail_sheet.dart';

/// Primary screen: Daily Mass briefing, 4-slot × N-candidate grid, Mass
/// Ordinary picker, and sticky confirmed-selection action bar.
class RecommendScreen extends StatefulWidget {
  const RecommendScreen({
    super.key,
    required this.controller,
    required this.onOpenSearchForSlot,
  });

  final ChantController controller;
  final void Function(MassSlot slot) onOpenSearchForSlot;

  @override
  State<RecommendScreen> createState() => _RecommendScreenState();
}

class _RecommendScreenState extends State<RecommendScreen> {
  bool _showRules = false;
  bool _showParishHistory = false;

  ChantController get ctrl => widget.controller;

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: ctrl.selectedDate,
      firstDate: DateTime(2020, 1, 1),
      lastDate: DateTime(2035, 12, 31),
      locale: const Locale('ko', 'KR'),
      helpText: '미사 날짜 선택 (주일·대축일)',
    );
    if (picked != null) {
      await ctrl.loadDate(picked);
    }
  }

  Future<void> _openManualMass() async {
    final mass = await ManualMassDialog.show(
      context,
      initialDate: ctrl.selectedDate,
      initialMass: ctrl.dailyMass,
    );
    if (mass != null) {
      await ctrl.applyManualMass(mass);
    }
  }

  Future<void> _openSlotBooksDialog() async {
    final initial = <MassSlot, Set<HymnBookId>>{
      for (final slot in MassSlot.values)
        slot: ctrl.crossBookPolicy.booksForSlot(slot),
    };
    final result = await SlotBooksDialog.show(
      context,
      initialOverrides: initial,
    );
    if (result != null) {
      ctrl.setSlotBookOverrides(result);
    }
  }

  Future<void> _copyKakaoQuick() async {
    final text = ctrl.exportKakao();
    if (text.isEmpty) return;
    await Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('카카오톡 공유용 확정 성가표를 복사했습니다.'),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _openExportSheet() async {
    await ExportSheet.show(
      context,
      kakaoText: ctrl.exportKakao(),
      bulletinText: ctrl.exportBulletin(),
      detailedText: ctrl.exportDetailed(),
    );
  }

  Future<void> _saveToHistory() async {
    final noteCtrl = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('본당 선곡 이력 저장'),
        content: SizedBox(
          width: 400,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${ctrl.dailyMass?.formattedDate ?? ''} ${ctrl.dailyMass?.liturgicalTitle ?? ''} 확정 성가 4곡을 저장합니다. 저장된 곡은 이후 최근 ${ctrl.excludeWeeks}주 중복 방지에 자동 반영됩니다.',
              ),
              const SizedBox(height: 12),
              TextField(
                controller: noteCtrl,
                decoration: const InputDecoration(
                  labelText: '메모 (선택)',
                  hintText: '예: 청년미사 반주 키 F조로 조정',
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('취소'),
          ),
          FilledButton.icon(
            onPressed: () => Navigator.of(context).pop(true),
            icon: const Icon(Icons.bookmark_added_outlined, size: 18),
            label: const Text('저장'),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      final rec = await ctrl.saveCurrentToHistory(note: noteCtrl.text.trim());
      if (!mounted) return;
      if (rec != null) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              '선곡 이력 저장 완료: ${rec.formattedDate} (${rec.liturgicalTitle})',
            ),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
    noteCtrl.dispose();
  }

  void _showDailyMassTextModal(DailyMass mass) {
    showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('${mass.formattedDate} ${mass.liturgicalTitle}'),
        content: SizedBox(
          width: 620,
          height: 520,
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _ReadingDetailBlock(
                  title: '입당송',
                  citation: mass.entranceAntiphon.citation,
                  body: mass.entranceAntiphon.body,
                ),
                _ReadingDetailBlock(title: '본기도', body: mass.collectPrayer),
                _ReadingDetailBlock(
                  title: '제1독서',
                  heading: mass.firstReading.heading,
                  citation: mass.firstReading.citation,
                  body: mass.firstReading.body,
                ),
                _ReadingDetailBlock(
                  title: '화답송',
                  citation: mass.responsorialPsalm.citation,
                  body: mass.responsorialPsalm.body,
                ),
                if (mass.secondReading != null)
                  _ReadingDetailBlock(
                    title: '제2독서',
                    heading: mass.secondReading!.heading,
                    citation: mass.secondReading!.citation,
                    body: mass.secondReading!.body,
                  ),
                _ReadingDetailBlock(
                  title: '복음 환호송',
                  citation: mass.gospelAcclamation.citation,
                  body: mass.gospelAcclamation.body,
                ),
                _ReadingDetailBlock(
                  title: '복음',
                  heading: mass.gospel.heading,
                  citation: mass.gospel.citation,
                  body: mass.gospel.body,
                ),
                _ReadingDetailBlock(
                  title: '예물 기도',
                  body: mass.prayerOverOfferings,
                ),
                _ReadingDetailBlock(
                  title: '영성체송',
                  citation: mass.communionAntiphon.citation,
                  body: mass.communionAntiphon.body,
                ),
                _ReadingDetailBlock(
                  title: '영성체 후 기도',
                  body: mass.prayerAfterCommunion,
                ),
                _ReadingDetailBlock(title: '오늘의 묵상', body: mass.reflection),
              ],
            ),
          ),
        ),
        actions: [
          FilledButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('닫기'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final mass = ctrl.dailyMass;
    final rec = ctrl.recommendation;

    return Column(
      children: [
        Expanded(
          child: RefreshIndicator(
            onRefresh: () => ctrl.loadDate(ctrl.selectedDate, forceRefresh: true),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final isWide = constraints.maxWidth >= 900;
                final horizontalPad = isWide ? 24.0 : 14.0;

                return ListView(
                  padding: EdgeInsets.fromLTRB(
                    horizontalPad,
                    14,
                    horizontalPad,
                    28,
                  ),
                  children: [
                    _buildDateStrip(context, isWide),
                    const SizedBox(height: 12),
                    if (ctrl.statusNotice != null) ...[
                      _buildStatusBanner(context, ctrl.statusNotice!),
                      const SizedBox(height: 12),
                    ],
                    if (ctrl.isLoadingMass && mass == null)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 64),
                        child: Center(child: CircularProgressIndicator()),
                      )
                    else if (mass != null && rec != null) ...[
                      if (ctrl.isLoadingMass)
                        const Padding(
                          padding: EdgeInsets.only(bottom: 10),
                          child: LinearProgressIndicator(),
                        ),
                      _buildMassBriefingCard(context, mass, rec),
                      if (ctrl.matchingParishHistory.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        _buildParishHistoryCard(
                          context,
                          mass,
                          ctrl.matchingParishHistory,
                        ),
                      ],
                      const SizedBox(height: 12),
                      _buildOptionsBar(context),
                      const SizedBox(height: 14),
                      _buildSlotsGrid(context, rec, isWide),
                      if (rec.massOrdinaryRecommendations.isNotEmpty) ...[
                        const SizedBox(height: 16),
                        _buildOrdinaryCard(context, rec),
                      ],
                    ],
                  ],
                );
              },
            ),
          ),
        ),
        if (rec != null) _buildConfirmedBottomBar(context),
      ],
    );
  }

  Widget _buildDateStrip(BuildContext context, bool isWide) {
    final cs = Theme.of(context).colorScheme;
    final d = ctrl.selectedDate;
    const weekdays = ['월', '화', '수', '목', '금', '토', '일'];
    final dateText =
        '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')} (${weekdays[d.weekday - 1]})';

    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        child: Wrap(
          spacing: 8,
          runSpacing: 8,
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  tooltip: '이전 주일 (-7일)',
                  visualDensity: VisualDensity.compact,
                  onPressed: ctrl.isLoadingMass ? null : () => ctrl.shiftWeeks(-1),
                  icon: const Icon(Icons.chevron_left),
                ),
                Flexible(
                  child: InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: ctrl.isLoadingMass ? null : _pickDate,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 7,
                      ),
                      decoration: BoxDecoration(
                        color: cs.primaryContainer.withValues(alpha: 0.55),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.calendar_today_outlined,
                              size: 16, color: cs.onPrimaryContainer),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              dateText,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context)
                                  .textTheme
                                  .titleSmall
                                  ?.copyWith(
                                    color: cs.onPrimaryContainer,
                                    fontWeight: FontWeight.w700,
                                  ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                IconButton(
                  tooltip: '다음 주일 (+7일)',
                  visualDensity: VisualDensity.compact,
                  onPressed: ctrl.isLoadingMass ? null : () => ctrl.shiftWeeks(1),
                  icon: const Icon(Icons.chevron_right),
                ),
              ],
            ),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                OutlinedButton.icon(
                  onPressed: ctrl.isLoadingMass
                      ? null
                      : () => ctrl.loadDate(ctrl.selectedDate, forceRefresh: true),
                  icon: const Icon(Icons.refresh, size: 18),
                  label: const Text('매일미사 새로고침'),
                ),
                FilledButton.tonalIcon(
                  onPressed: _openManualMass,
                  icon: const Icon(Icons.edit_note, size: 18),
                  label: const Text('직접 입력'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStatusBanner(BuildContext context, String message) {
    final cs = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: cs.secondaryContainer.withValues(alpha: 0.6),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: cs.outlineVariant),
      ),
      child: Row(
        children: [
          Icon(Icons.info_outline, size: 19, color: cs.onSecondaryContainer),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: Theme.of(context)
                  .textTheme
                  .bodySmall
                  ?.copyWith(color: cs.onSecondaryContainer),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMassBriefingCard(
    BuildContext context,
    DailyMass mass,
    MassRecommendation rec,
  ) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    final vestmentColor = LiturgicalTheme.badgeColor(mass.color);

    final citations = <(String, String)>[
      if (mass.firstReading.citation.isNotEmpty)
        ('제1독서', mass.firstReading.citation),
      if (mass.responsorialPsalm.citation.isNotEmpty)
        ('화답송', mass.responsorialPsalm.citation),
      if (mass.secondReading != null && mass.secondReading!.citation.isNotEmpty)
        ('제2독서', mass.secondReading!.citation),
      if (mass.gospel.citation.isNotEmpty) ('복음', mass.gospel.citation),
    ];

    final isDark = Theme.of(context).brightness == Brightness.dark;

    return ClipRRect(
      borderRadius: BorderRadius.circular(18),
      child: Container(
        decoration: BoxDecoration(
          color: isDark ? LiturgicalTheme.darkCard : LiturgicalTheme.paperCard,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: isDark
                ? const Color(0xFF344039)
                : LiturgicalTheme.hairlineBorder,
          ),
        ),
        child: Stack(
          children: [
            Positioned(
              right: 0,
              top: 0,
              bottom: 0,
              width: 340,
              child: IgnorePointer(
                child: Opacity(
                  opacity: isDark ? 0.22 : 0.42,
                  child: Image.asset(
                    'assets/brand/banner-sunrise.jpg',
                    fit: BoxFit.cover,
                    alignment: Alignment.centerRight,
                    errorBuilder: (_, _, _) => const SizedBox.shrink(),
                  ),
                ),
              ),
            ),
            Positioned.fill(
              child: IgnorePointer(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.centerLeft,
                      end: Alignment.centerRight,
                      stops: const [0.0, 0.62, 1.0],
                      colors: isDark
                          ? [
                              LiturgicalTheme.darkCard,
                              LiturgicalTheme.darkCard.withValues(alpha: 0.92),
                              LiturgicalTheme.darkCard.withValues(alpha: 0.25),
                            ]
                          : [
                              LiturgicalTheme.paperCard,
                              LiturgicalTheme.paperCard.withValues(alpha: 0.92),
                              LiturgicalTheme.paperCard.withValues(alpha: 0.18),
                            ],
                    ),
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 18,
                        height: 2,
                        decoration: BoxDecoration(
                          color: LiturgicalTheme.brandGold,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                      const SizedBox(width: 7),
                      Text(
                        '동광성당 나타나엘 청년회 · 주일미사 전례',
                        style: tt.labelSmall?.copyWith(
                          color: isDark
                              ? const Color(0xFFE4C481)
                              : LiturgicalTheme.brandGold,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.3,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 12,
                  height: 12,
                  margin: const EdgeInsets.only(top: 6),
                  decoration: BoxDecoration(
                    color: vestmentColor,
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: cs.outlineVariant,
                      width: 1,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            mass.liturgicalTitle,
                            style: tt.titleLarge?.copyWith(
                              fontFamily: 'Gowun Batang',
                              fontWeight: FontWeight.w700,
                              color: isDark
                                  ? const Color(0xFFF6F2EA)
                                  : LiturgicalTheme.brandOliveDeep,
                            ),
                          ),
                          _PillBadge(
                            label: mass.color.koreanName,
                            color: vestmentColor,
                          ),
                          _PillBadge(
                            label: mass.season.koreanName,
                            color: cs.primary,
                          ),
                          _PillBadge(
                            label: '${mass.cycle.koreanName} (${mass.liturgicalYear})',
                            color: const Color(0xFF00695C),
                          ),
                          _PillBadge(
                            label: mass.rank.koreanName,
                            color: mass.isSolemnityOrFeast
                                ? cs.tertiary
                                : cs.secondary,
                          ),
                          if (ctrl.isFromLocalBundle)
                            const _PillBadge(
                              label: '내장 매일미사 JSON',
                              color: Color(0xFF2E7D32),
                            )
                          else if (ctrl.isOfflineFallback)
                            _PillBadge(
                              label: '오프라인/수동',
                              color: cs.secondary,
                            ),
                        ],
                      ),
                      if (mass.subtitle.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            mass.subtitle,
                            style: tt.bodyMedium
                                ?.copyWith(color: cs.onSurfaceVariant),
                          ),
                        ),
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          '주차 전례: ${WeeklyLiturgicalProfile.forMass(mass).shortLabel}',
                          style: tt.bodySmall?.copyWith(
                            color: cs.primary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                TextButton.icon(
                  onPressed: () => _showDailyMassTextModal(mass),
                  icon: const Icon(Icons.menu_book_outlined, size: 18),
                  label: const Text('전례 본문'),
                ),
              ],
            ),
            if (citations.isNotEmpty) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: citations
                    .map(
                      (c) => Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: cs.surfaceContainerHighest.withValues(alpha: 0.6),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          '${c.$1}: ${c.$2}',
                          style: tt.bodySmall?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    )
                    .toList(),
              ),
            ],
            if (mass.extractedThemes.isNotEmpty) ...[
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: mass.extractedThemes
                    .map(
                      (t) => Text(
                        '#$t',
                        style: tt.labelLarge?.copyWith(
                          color: cs.primary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    )
                    .toList(),
              ),
            ],
            const SizedBox(height: 8),
            InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () => setState(() => _showRules = !_showRules),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      _showRules ? Icons.expand_less : Icons.expand_more,
                      size: 18,
                      color: cs.onSurfaceVariant,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      '적용된 전례 규칙 (${rec.appliedRules.length}건)',
                      style: tt.labelMedium?.copyWith(
                        color: cs.onSurfaceVariant,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (_showRules)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: rec.appliedRules
                      .map(
                        (r) => Padding(
                          padding: const EdgeInsets.only(bottom: 3),
                          child: Text(
                            '• $r',
                            style: tt.bodySmall
                                ?.copyWith(color: cs.onSurfaceVariant),
                          ),
                        ),
                      )
                      .toList(),
                ),
              ),
          ],
        ),
      ),
          ],
        ),
      ),
    );
  }

  Widget _buildParishHistoryCard(
    BuildContext context,
    DailyMass mass,
    List<ParishSundayRecord> records,
  ) {
    final tt = Theme.of(context).textTheme;
    const tealAccent = Color(0xFF00695C);
    final sameCycleRecords =
        records.where((r) => r.cycle == mass.cycle).toList();
    final visibleRecords = _showParishHistory
        ? records
        : (sameCycleRecords.isNotEmpty
            ? sameCycleRecords.take(1).toList()
            : records.take(1).toList());

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () =>
                  setState(() => _showParishHistory = !_showParishHistory),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(
                  children: [
                    const Icon(Icons.history_edu_outlined,
                        size: 20, color: tealAccent),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            '역대 우리 성당 같은 주일 성가표',
                            style: tt.titleSmall
                                ?.copyWith(fontWeight: FontWeight.w800),
                          ),
                          _PillBadge(
                            label:
                                '총 ${records.length}년 · ${mass.cycle.koreanName} ${sameCycleRecords.length}건',
                            color: tealAccent,
                          ),
                        ],
                      ),
                    ),
                    Text(
                      _showParishHistory ? '접기' : '전체 보기',
                      style: tt.labelMedium?.copyWith(
                        color: tealAccent,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Icon(
                      _showParishHistory
                          ? Icons.expand_less
                          : Icons.expand_more,
                      size: 20,
                      color: tealAccent,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 8),
            for (var i = 0; i < visibleRecords.length; i++) ...[
              _buildParishRecordRow(context, mass, visibleRecords[i]),
              if (i < visibleRecords.length - 1) const SizedBox(height: 8),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildParishRecordRow(
    BuildContext context,
    DailyMass mass,
    ParishSundayRecord rec,
  ) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    const tealAccent = Color(0xFF00695C);
    final isSameCycle = rec.cycle == mass.cycle;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: isSameCycle
            ? tealAccent.withValues(alpha: 0.07)
            : cs.surfaceContainerHighest.withValues(alpha: 0.3),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: isSameCycle
              ? tealAccent.withValues(alpha: 0.35)
              : cs.outlineVariant.withValues(alpha: 0.7),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 6,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                '${rec.date} (${rec.rawTitle})',
                style: tt.labelLarge?.copyWith(fontWeight: FontWeight.w700),
              ),
              if (isSameCycle)
                _MicroTag(
                  label: '★ 3년 주기 일치 (${rec.cycle.koreanName})',
                  color: tealAccent,
                  filled: true,
                )
              else
                _MicroTag(
                  label: rec.cycle.koreanName,
                  color: cs.onSurfaceVariant,
                ),
            ],
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              for (final slot in MassSlot.values)
                if (rec.forSlot(slot).isNotEmpty)
                  for (final entry in rec.forSlot(slot))
                    _buildParishSongChip(context, slot, entry),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildParishSongChip(
    BuildContext context,
    MassSlot slot,
    ParishSongEntry entry,
  ) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    final song = entry.uid != null ? ctrl.findSongByUid(entry.uid!) : null;

    final chip = Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: cs.surface,
        borderRadius: BorderRadius.circular(7),
        border: Border.all(color: cs.outlineVariant),
      ),
      child: Text(
        '${slot.shortLabel}: ${entry.shortDisplay}',
        style: tt.bodySmall?.copyWith(
          fontWeight: song != null ? FontWeight.w600 : FontWeight.w400,
          color: song != null ? cs.onSurface : cs.onSurfaceVariant,
        ),
      ),
    );

    if (song == null) return chip;
    return InkWell(
      borderRadius: BorderRadius.circular(7),
      onTap: () => _openSongDetail(song, slot),
      child: chip,
    );
  }

  Widget _buildOptionsBar(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Wrap(
          spacing: 10,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          alignment: WrapAlignment.spaceBetween,
          children: [
            Wrap(
              spacing: 6,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  '성가집:',
                  style: Theme.of(context)
                      .textTheme
                      .labelLarge
                      ?.copyWith(color: cs.onSurfaceVariant),
                ),
                for (final mode in BookSelectionMode.values)
                  ChoiceChip(
                    label: Text(mode.label),
                    selected: ctrl.bookMode == mode,
                    onSelected: (_) {
                      if (mode == BookSelectionMode.custom) {
                        _openSlotBooksDialog();
                      } else {
                        ctrl.setBookMode(mode);
                      }
                    },
                  ),
                if (ctrl.bookMode == BookSelectionMode.custom)
                  IconButton(
                    tooltip: '순서별 성가집 다시 설정',
                    onPressed: _openSlotBooksDialog,
                    icon: const Icon(Icons.tune, size: 18),
                  ),
              ],
            ),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                if (ctrl.parishArchive.isNotEmpty)
                  FilterChip(
                    avatar: const Icon(Icons.history_edu_outlined, size: 16),
                    label: const Text('본당 3년주기 반영'),
                    selected: ctrl.useParishArchive,
                    onSelected: ctrl.setUseParishArchive,
                  ),
                DropdownButtonHideUnderline(
                  child: DropdownButton<int>(
                    value: ctrl.candidatesPerSlot,
                    isDense: true,
                    items: const [3, 4, 5, 6]
                        .map((n) => DropdownMenuItem(
                              value: n,
                              child: Text('순서별 $n곡'),
                            ))
                        .toList(),
                    onChanged: (v) {
                      if (v != null) ctrl.setCandidatesPerSlot(v);
                    },
                  ),
                ),
                DropdownButtonHideUnderline(
                  child: DropdownButton<int>(
                    value: ctrl.excludeWeeks,
                    isDense: true,
                    items: const [0, 4, 6, 8, 12]
                        .map((w) => DropdownMenuItem(
                              value: w,
                              child: Text(w == 0 ? '중복 방지 꺼짐' : '최근 $w주 제외'),
                            ))
                        .toList(),
                    onChanged: (v) {
                      if (v != null) ctrl.setExcludeWeeks(v);
                    },
                  ),
                ),
                OutlinedButton.icon(
                  onPressed: ctrl.rerollAllSlots,
                  icon: const Icon(Icons.casino_outlined, size: 18),
                  label: const Text('전체 재추천'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSlotsGrid(
    BuildContext context,
    MassRecommendation rec,
    bool isWide,
  ) {
    final slotWidgets = MassSlot.values
        .map((slot) => _buildSlotCard(context, slot, rec.forSlot(slot)))
        .toList();

    if (!isWide) {
      return Column(
        children: [
          for (var i = 0; i < slotWidgets.length; i++) ...[
            slotWidgets[i],
            if (i < slotWidgets.length - 1) const SizedBox(height: 12),
          ],
        ],
      );
    }

    // 2x2 Desktop / Tablet Grid matching the PRD wireframe
    return Column(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: slotWidgets[0]),
            const SizedBox(width: 14),
            Expanded(child: slotWidgets[1]),
          ],
        ),
        const SizedBox(height: 14),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: slotWidgets[2]),
            const SizedBox(width: 14),
            Expanded(child: slotWidgets[3]),
          ],
        ),
      ],
    );
  }

  Widget _buildSlotCard(
    BuildContext context,
    MassSlot slot,
    List<HymnCandidate> candidates,
  ) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    final confirmed = ctrl.confirmedSongs[slot];
    final warnings =
        confirmed != null ? ctrl.validateSong(confirmed, slot: slot) : const <LiturgicalWarning>[];
    final confirmedIsManual = confirmed != null &&
        !candidates.any((c) => c.song.uid == confirmed.uid);

    final slotNumber = slot.index + 1;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 26,
                  height: 26,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: cs.primary,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    '$slotNumber',
                    style: tt.labelLarge?.copyWith(
                      color: cs.onPrimary,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${slot.fullLabel} (후보 ${candidates.length}곡)',
                        style:
                            tt.titleMedium?.copyWith(fontWeight: FontWeight.w800),
                      ),
                      Text(
                        _slotPriorityHint(slot, ctrl.dailyMass?.season),
                        style: tt.labelSmall?.copyWith(
                          color: cs.onSurfaceVariant,
                        ),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: '${slot.fullLabel} 재추천',
                  onPressed: () => ctrl.rerollSlot(slot),
                  icon: const Icon(Icons.refresh, size: 19),
                  visualDensity: VisualDensity.compact,
                ),
                TextButton.icon(
                  onPressed: () => widget.onOpenSearchForSlot(slot),
                  icon: const Icon(Icons.search, size: 16),
                  label: const Text('수동 검색'),
                  style: TextButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                  ),
                ),
              ],
            ),

            // Liturgical validation warnings for the confirmed song in this slot
            if (warnings.isNotEmpty) ...[
              const SizedBox(height: 8),
              for (final w in warnings)
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 6),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                  decoration: BoxDecoration(
                    color: w.severity == 'error'
                        ? cs.errorContainer
                        : Colors.amber.withValues(alpha: 0.16),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        w.severity == 'error'
                            ? Icons.error_outline
                            : Icons.warning_amber_rounded,
                        size: 17,
                        color: w.severity == 'error'
                            ? cs.onErrorContainer
                            : Colors.amber.shade900,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          w.message,
                          style: tt.bodySmall?.copyWith(
                            color: w.severity == 'error'
                                ? cs.onErrorContainer
                                : Colors.amber.shade900,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
            ],

            // If a song was manually selected outside the 4 candidates, pin it on top.
            if (confirmedIsManual) ...[
              const SizedBox(height: 8),
              _ManualSelectedTile(
                song: confirmed,
                onInspect: () => _openSongDetail(confirmed, slot),
              ),
            ],

            const SizedBox(height: 8),
            if (candidates.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 16),
                child: Text(
                  '조건에 맞는 후보곡이 없습니다. 성가집 필터나 중복 방지 주간을 조정해 보세요.',
                  style: tt.bodySmall?.copyWith(color: cs.onSurfaceVariant),
                ),
              )
            else
              for (var i = 0; i < candidates.length; i++) ...[
                _CandidateTile(
                  candidate: candidates[i],
                  selected: confirmed?.uid == candidates[i].song.uid,
                  onSelect: () =>
                      ctrl.selectSongForSlot(slot, candidates[i].song),
                  onInspect: () => _openSongDetail(candidates[i].song, slot),
                ),
                if (i < candidates.length - 1) const SizedBox(height: 8),
              ],
          ],
        ),
      ),
    );
  }

  String _slotPriorityHint(MassSlot slot, LiturgicalSeason? season) {
    return switch (slot) {
      MassSlot.entrance => '1순위 입당송·복음 → 2순위 시기·주차 → 3순위 역대 이력',
      MassSlot.offertory => '1순위 말씀(복음→1독서→2독서) → 2순위 시기·주차 → 3순위 이력',
      MassSlot.communion => season == LiturgicalSeason.ordinary
          ? '1순위 파스카 개괄·시기 → 2순위 말씀 → 3순위 역대 이력'
          : '1순위 시기·주차 → 2순위 말씀 → 3순위 역대 이력',
      MassSlot.recessional => '1순위 시기·주차 → 2순위 말씀 → 3순위 역대 이력',
    };
  }

  void _openSongDetail(Song song, MassSlot slot) {
    SongDetailSheet.show(
      context,
      song: song,
      dailyMass: ctrl.dailyMass,
      warnings: ctrl.validateSong(song, slot: slot),
      targetSlot: slot,
      onAssignToSlot: (pickedSlot) {
        ctrl.selectSongForSlot(pickedSlot, song);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('${pickedSlot.fullLabel}: ${song.displayLabel} 확정'),
            behavior: SnackBarBehavior.floating,
          ),
        );
      },
    );
  }

  Widget _buildOrdinaryCard(BuildContext context, MassRecommendation rec) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.music_note_rounded, color: cs.primary),
                const SizedBox(width: 8),
                Text(
                  '추천 장미사곡 (통상문 1~79번)',
                  style: tt.titleMedium?.copyWith(fontWeight: FontWeight.w800),
                ),
              ],
            ),
            const SizedBox(height: 10),
            for (final ord in rec.massOrdinaryRecommendations) ...[
              InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: () => ctrl.selectOrdinaryComposer(ord.set.composer),
                child: Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: ctrl.selectedOrdinaryComposer == ord.set.composer
                        ? cs.primaryContainer.withValues(alpha: 0.45)
                        : cs.surfaceContainerHighest.withValues(alpha: 0.35),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: ctrl.selectedOrdinaryComposer == ord.set.composer
                          ? cs.primary
                          : cs.outlineVariant,
                      width: ctrl.selectedOrdinaryComposer == ord.set.composer
                          ? 1.5
                          : 1,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            ctrl.selectedOrdinaryComposer == ord.set.composer
                                ? Icons.radio_button_checked
                                : Icons.radio_button_off,
                            size: 18,
                            color: cs.primary,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              '[${ord.set.bookId.shortName} ${ord.set.startNo}~${ord.set.endNo}] ${ord.set.composer} 미사곡',
                              style: tt.titleSmall
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        ord.liturgicalNote,
                        style: tt.bodySmall?.copyWith(color: cs.primary),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        '사용곡: ${ord.activeItems.map((e) => '${e.songNo}.${e.title}').join(', ')}',
                        style: tt.bodySmall,
                      ),
                      if (ord.omittedParts.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 3),
                          child: Text(
                            '생략곡: ${ord.omittedParts.join(', ')}',
                            style: tt.bodySmall
                                ?.copyWith(color: cs.onSurfaceVariant),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildConfirmedBottomBar(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    final warningsMap = ctrl.confirmedWarnings;
    final errorCount = warningsMap.values
        .expand((list) => list)
        .where((w) => w.severity == 'error')
        .length;

    final summaryParts = MassSlot.values.map((slot) {
      final s = ctrl.confirmedSongs[slot];
      if (s == null) return '${slot.shortLabel} -';
      return '${slot.shortLabel} ${s.songNo}';
    }).join(' · ');

    return Container(
      decoration: BoxDecoration(
        color: cs.surface,
        border: Border(top: BorderSide(color: cs.outlineVariant)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 8,
            offset: const Offset(0, -2),
          ),
        ],
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      child: SafeArea(
        top: false,
        child: Wrap(
          spacing: 12,
          runSpacing: 8,
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  errorCount > 0
                      ? Icons.error_outline
                      : Icons.check_circle_outline,
                  color: errorCount > 0 ? cs.error : cs.primary,
                  size: 20,
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    errorCount > 0
                        ? '확정: $summaryParts (전례 경고 $errorCount건)'
                        : '확정: $summaryParts',
                    style: tt.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                      color: errorCount > 0 ? cs.error : null,
                    ),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                OutlinedButton.icon(
                  onPressed: _saveToHistory,
                  icon: const Icon(Icons.bookmark_add_outlined, size: 18),
                  label: const Text('이력 저장'),
                ),
                FilledButton.tonalIcon(
                  onPressed: _copyKakaoQuick,
                  icon: const Icon(Icons.copy, size: 17),
                  label: const Text('카톡 복사'),
                ),
                FilledButton.icon(
                  onPressed: _openExportSheet,
                  icon: const Icon(Icons.ios_share, size: 17),
                  label: const Text('내보내기'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _CandidateTile extends StatelessWidget {
  const _CandidateTile({
    required this.candidate,
    required this.selected,
    required this.onSelect,
    required this.onInspect,
  });

  final HymnCandidate candidate;
  final bool selected;
  final VoidCallback onSelect;
  final VoidCallback onInspect;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    final song = candidate.song;
    final roleColor = LiturgicalTheme.roleColor(candidate.role, cs);

    return Material(
      color: selected
          ? cs.primaryContainer.withValues(alpha: 0.45)
          : cs.surfaceContainerHighest.withValues(alpha: 0.28),
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onSelect,
        child: Container(
          padding: const EdgeInsets.all(11),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: selected ? cs.primary : cs.outlineVariant.withValues(alpha: 0.7),
              width: selected ? 1.6 : 1,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Icon(
                      selected
                          ? Icons.radio_button_checked
                          : Icons.radio_button_off,
                      size: 19,
                      color: selected ? cs.primary : cs.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 7,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: song.bookId == HymnBookId.najuno
                                    ? cs.primary.withValues(alpha: 0.14)
                                    : cs.tertiary.withValues(alpha: 0.16),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Text(
                                '${song.bookId.shortName} ${song.songNo}',
                                style: tt.labelSmall?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  color: song.bookId == HymnBookId.najuno
                                      ? cs.primary
                                      : cs.tertiary,
                                ),
                              ),
                            ),
                            const SizedBox(width: 7),
                            Expanded(
                              child: Text(
                                song.title,
                                style: tt.titleSmall?.copyWith(
                                  fontWeight: FontWeight.w700,
                                ),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          children: [
                            _MicroTag(
                              label: candidate.role.koreanLabel,
                              color: roleColor,
                            ),
                            _MicroTag(
                              label: song.singability.koreanName,
                              color: cs.onSurfaceVariant,
                            ),
                            if (song.pdfPageStart != null)
                              _MicroTag(
                                label: 'p.${song.pdfPageStart}',
                                color: cs.secondary,
                              ),
                            if (candidate.matchedScriptures.isNotEmpty)
                              _MicroTag(
                                label: '★ ${candidate.matchedScriptures.first}',
                                color: cs.primary,
                                filled: true,
                              ),
                            if (candidate.parishHistoryNote != null)
                              _MicroTag(
                                label: '⛪ ${candidate.parishHistoryNote!}',
                                color: const Color(0xFF00695C),
                                filled: true,
                              ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          candidate.rationale,
                          style: tt.bodySmall?.copyWith(
                            color: cs.onSurfaceVariant,
                            height: 1.35,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      IconButton(
                        tooltip: '곡 상세 및 전례 검증',
                        onPressed: onInspect,
                        icon: const Icon(Icons.info_outline, size: 18),
                        visualDensity: VisualDensity.compact,
                      ),
                      Text(
                        '${candidate.totalScore.toStringAsFixed(0)}점',
                        style: tt.labelSmall?.copyWith(
                          color: cs.onSurfaceVariant,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ManualSelectedTile extends StatelessWidget {
  const _ManualSelectedTile({
    required this.song,
    required this.onInspect,
  });

  final Song song;
  final VoidCallback onInspect;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: cs.tertiaryContainer.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: cs.tertiary, width: 1.4),
      ),
      child: Row(
        children: [
          Icon(Icons.push_pin_rounded, size: 18, color: cs.tertiary),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '수동 확정곡 · ${song.displayLabel}',
                  style: tt.titleSmall?.copyWith(fontWeight: FontWeight.w700),
                ),
                if (song.scriptureRefs.isNotEmpty)
                  Text(
                    '성경: ${song.scriptureRefs.map((e) => e.display).join(', ')}',
                    style: tt.bodySmall?.copyWith(color: cs.onSurfaceVariant),
                  ),
              ],
            ),
          ),
          IconButton(
            tooltip: '상세 보기',
            onPressed: onInspect,
            icon: const Icon(Icons.info_outline, size: 18),
          ),
        ],
      ),
    );
  }
}

class _PillBadge extends StatelessWidget {
  const _PillBadge({required this.label, required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
              color: color,
              fontWeight: FontWeight.w700,
            ),
      ),
    );
  }
}

class _MicroTag extends StatelessWidget {
  const _MicroTag({
    required this.label,
    required this.color,
    this.filled = false,
  });

  final String label;
  final Color color;
  final bool filled;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: filled ? color.withValues(alpha: 0.16) : Colors.transparent,
        borderRadius: BorderRadius.circular(5),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
              color: color,
              fontWeight: filled ? FontWeight.w700 : FontWeight.w500,
            ),
      ),
    );
  }
}

class _ReadingDetailBlock extends StatelessWidget {
  const _ReadingDetailBlock({
    required this.title,
    this.heading = '',
    this.citation = '',
    required this.body,
  });

  final String title;
  final String heading;
  final String citation;
  final String body;

  @override
  Widget build(BuildContext context) {
    if (body.isEmpty && citation.isEmpty && heading.isEmpty) {
      return const SizedBox.shrink();
    }
    final tt = Theme.of(context).textTheme;
    final cs = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                title,
                style: tt.titleSmall?.copyWith(
                  color: cs.primary,
                  fontWeight: FontWeight.w800,
                ),
              ),
              if (citation.isNotEmpty) ...[
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    citation,
                    style: tt.labelMedium?.copyWith(color: cs.onSurfaceVariant),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ],
          ),
          if (heading.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 3),
              child: Text(
                heading,
                style: tt.bodyMedium?.copyWith(fontWeight: FontWeight.w700),
              ),
            ),
          if (body.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(body, style: tt.bodyMedium?.copyWith(height: 1.5)),
            ),
          const Divider(height: 20),
        ],
      ),
    );
  }
}
