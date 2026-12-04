import 'package:chant/chant.dart';
import 'package:material_ui/material_ui.dart';

/// Dialog for configuring per-slot cross-hymnal selection (FR-11).
class SlotBooksDialog extends StatefulWidget {
  const SlotBooksDialog({
    super.key,
    required this.initialOverrides,
  });

  final Map<MassSlot, Set<HymnBookId>> initialOverrides;

  static Future<Map<MassSlot, Set<HymnBookId>>?> show(
    BuildContext context, {
    required Map<MassSlot, Set<HymnBookId>> initialOverrides,
  }) {
    return showDialog<Map<MassSlot, Set<HymnBookId>>>(
      context: context,
      builder: (_) => SlotBooksDialog(initialOverrides: initialOverrides),
    );
  }

  @override
  State<SlotBooksDialog> createState() => _SlotBooksDialogState();
}

class _SlotBooksDialogState extends State<SlotBooksDialog> {
  late Map<MassSlot, Set<HymnBookId>> _draft;

  @override
  void initState() {
    super.initState();
    _draft = {
      for (final slot in MassSlot.values)
        slot: Set<HymnBookId>.from(
          widget.initialOverrides[slot] ?? {HymnBookId.najuno},
        ),
    };
  }

  void _toggleBook(MassSlot slot, HymnBookId book) {
    setState(() {
      final set = _draft[slot]!;
      if (set.contains(book)) {
        if (set.length > 1) set.remove(book);
      } else {
        set.add(book);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Row(
        children: [
          Icon(Icons.tune),
          SizedBox(width: 8),
          Text('순서별 교차 성가집 지정'),
        ],
      ),
      content: SizedBox(
        width: 440,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '예: 입당·성체는 『가톨릭 성가』, 봉헌·파견은 『나는 주님께 노래하리라』처럼 순서별로 원하는 성가집을 조합할 수 있습니다.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 16),
            for (final slot in MassSlot.values) ...[
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    SizedBox(
                      width: 82,
                      child: Text(
                        slot.fullLabel,
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                    ),
                    Expanded(
                      child: Wrap(
                        spacing: 8,
                        children: HymnBookId.values.map((book) {
                          final selected = _draft[slot]!.contains(book);
                          return FilterChip(
                            label: Text(book.shortName),
                            selected: selected,
                            onSelected: (_) => _toggleBook(slot, book),
                          );
                        }).toList(),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('취소'),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(_draft),
          child: const Text('적용'),
        ),
      ],
    );
  }
}
