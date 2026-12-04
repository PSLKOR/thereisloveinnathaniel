import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

/// Dialog allowing users to input or customize a Sunday/Special Mass offline
/// (FR-01 fallback mode for special Masses or offline environments).
class ManualMassDialog extends StatefulWidget {
  const ManualMassDialog({
    super.key,
    required this.initialDate,
    this.initialMass,
  });

  final DateTime initialDate;
  final DailyMass? initialMass;

  static Future<DailyMass?> show(
    BuildContext context, {
    required DateTime initialDate,
    DailyMass? initialMass,
  }) {
    return showDialog<DailyMass>(
      context: context,
      builder: (context) => ManualMassDialog(
        initialDate: initialDate,
        initialMass: initialMass,
      ),
    );
  }

  @override
  State<ManualMassDialog> createState() => _ManualMassDialogState();
}

class _ManualMassDialogState extends State<ManualMassDialog> {
  late LiturgicalSeason _season;
  late LiturgicalColor _color;
  late TextEditingController _titleCtrl;
  late TextEditingController _firstCtrl;
  late TextEditingController _psalmCtrl;
  late TextEditingController _gospelCtrl;
  late TextEditingController _summaryCtrl;

  @override
  void initState() {
    super.initState();
    final m = widget.initialMass;
    _season = m?.season ?? LiturgicalSeason.ordinary;
    _color = m?.color ?? LiturgicalColor.green;
    _titleCtrl = TextEditingController(text: m?.liturgicalTitle ?? '주일 미사');
    _firstCtrl = TextEditingController(text: m?.firstReading.citation ?? '');
    _psalmCtrl = TextEditingController(text: m?.responsorialPsalm.citation ?? '');
    _gospelCtrl = TextEditingController(text: m?.gospel.citation ?? '');
    _summaryCtrl = TextEditingController(text: m?.gospel.body ?? '');
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _firstCtrl.dispose();
    _psalmCtrl.dispose();
    _gospelCtrl.dispose();
    _summaryCtrl.dispose();
    super.dispose();
  }

  void _applyPreset({
    required String title,
    required LiturgicalSeason season,
    required LiturgicalColor color,
    required String first,
    required String psalm,
    required String gospel,
    required String summary,
  }) {
    setState(() {
      _season = season;
      _color = color;
      _titleCtrl.text = title;
      _firstCtrl.text = first;
      _psalmCtrl.text = psalm;
      _gospelCtrl.text = gospel;
      _summaryCtrl.text = summary;
    });
  }

  void _submit() {
    final title =
        _titleCtrl.text.trim().isEmpty ? '${_season.koreanName} 주일' : _titleCtrl.text.trim();
    final mass = DailyMassClient.fromManualInput(
      date: widget.initialDate,
      liturgicalTitle: title,
      season: _season,
      color: _color,
      firstReadingCitation:
          _firstCtrl.text.trim().isEmpty ? null : _firstCtrl.text.trim(),
      psalmCitation:
          _psalmCtrl.text.trim().isEmpty ? null : _psalmCtrl.text.trim(),
      gospelCitation:
          _gospelCtrl.text.trim().isEmpty ? null : _gospelCtrl.text.trim(),
      summaryText: _summaryCtrl.text.trim(),
    );
    Navigator.of(context).pop(mass);
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return AlertDialog(
      title: const Row(
        children: [
          Icon(Icons.edit_calendar_outlined),
          SizedBox(width: 8),
          Text('매일미사 직접 입력 / 특수 미사'),
        ],
      ),
      content: SizedBox(
        width: 520,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                '빠른 예시 프리셋 (오프라인 테스트용)',
                style: Theme.of(context)
                    .textTheme
                    .labelMedium
                    ?.copyWith(color: cs.onSurfaceVariant),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  ActionChip(
                    label: const Text('대림 제2주일'),
                    onPressed: () => _applyPreset(
                      title: '대림 제2주일',
                      season: LiturgicalSeason.advent,
                      color: LiturgicalColor.violet,
                      first: '이사 40,1-5.9-11',
                      psalm: '시편 85',
                      gospel: '마르 1,1-8',
                      summary: '광야에서 주님의 길을 닦아라. 깨어 주님 오심을 기다리라.',
                    ),
                  ),
                  ActionChip(
                    label: const Text('사순 제1주일'),
                    onPressed: () => _applyPreset(
                      title: '사순 제1주일',
                      season: LiturgicalSeason.lent,
                      color: LiturgicalColor.violet,
                      first: '창세 9,8-15',
                      psalm: '시편 51',
                      gospel: '마르 1,12-15',
                      summary: '회개하고 복음을 믿어라. 광야의 유혹과 십자가 자비.',
                    ),
                  ),
                  ActionChip(
                    label: const Text('부활 제4주일(착한 목자)'),
                    onPressed: () => _applyPreset(
                      title: '부활 제4주일 (성소 주일)',
                      season: LiturgicalSeason.easter,
                      color: LiturgicalColor.white,
                      first: '사도 4,8-12',
                      psalm: '시편 23',
                      gospel: '요한 10,7-18',
                      summary: '나는 착한 목자다. 부활하신 주님의 생명과 양들을 위한 사랑.',
                    ),
                  ),
                  ActionChip(
                    label: const Text('연중 (생명의 빵)'),
                    onPressed: () => _applyPreset(
                      title: '연중 제19주일',
                      season: LiturgicalSeason.ordinary,
                      color: LiturgicalColor.green,
                      first: '1열왕 19,4-8',
                      psalm: '시편 34',
                      gospel: '요한 6,41-51',
                      summary: '나는 하늘에서 내려온 생명의 빵이다. 주님 안에 머물며 파견되라.',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              TextField(
                controller: _titleCtrl,
                decoration: const InputDecoration(
                  labelText: '전례일명 / 미사 명칭',
                  hintText: '예: 청년성서모임 연수 미사, 대림 제2주일',
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<LiturgicalSeason>(
                      initialValue: _season,
                      decoration: const InputDecoration(labelText: '전례 시기'),
                      items: LiturgicalSeason.values
                          .map((s) => DropdownMenuItem(
                                value: s,
                                child: Text(s.koreanName),
                              ))
                          .toList(),
                      onChanged: (v) {
                        if (v == null) return;
                        setState(() {
                          _season = v;
                          _color = switch (v) {
                            LiturgicalSeason.advent || LiturgicalSeason.lent =>
                              LiturgicalColor.violet,
                            LiturgicalSeason.christmas ||
                            LiturgicalSeason.easter =>
                              LiturgicalColor.white,
                            LiturgicalSeason.ordinary => LiturgicalColor.green,
                          };
                        });
                      },
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: DropdownButtonFormField<LiturgicalColor>(
                      initialValue: _color,
                      decoration: const InputDecoration(labelText: '제의 색'),
                      items: LiturgicalColor.values
                          .map((c) => DropdownMenuItem(
                                value: c,
                                child: Text(c.koreanName),
                              ))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setState(() => _color = v);
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _firstCtrl,
                decoration: const InputDecoration(
                  labelText: '제1독서 구절 (선택)',
                  hintText: '예: 이사 40,1-5',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _psalmCtrl,
                decoration: const InputDecoration(
                  labelText: '화답송 시편 (선택)',
                  hintText: '예: 시편 23',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _gospelCtrl,
                decoration: const InputDecoration(
                  labelText: '복음 구절 (성경색인 정밀 매칭)',
                  hintText: '예: 요한 10,7-18 또는 마태 28,16-20',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _summaryCtrl,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: '핵심 말씀 / 미사 주제 요약 (선택)',
                  hintText: '예: 부활 증언과 세상 파견, 사랑과 일치의 메시지',
                ),
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('취소'),
        ),
        FilledButton.icon(
          onPressed: _submit,
          icon: const Icon(Icons.auto_awesome),
          label: const Text('이 내용으로 추천 생성'),
        ),
      ],
    );
  }
}
