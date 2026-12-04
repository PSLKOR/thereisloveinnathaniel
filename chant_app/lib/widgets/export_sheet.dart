import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

/// Modal preview & 1-click clipboard copy sheet for KakaoTalk, Bulletin, and
/// Detailed Report formats (FR-05).
class ExportSheet extends StatefulWidget {
  const ExportSheet({
    super.key,
    required this.kakaoText,
    required this.bulletinText,
    required this.detailedText,
  });

  final String kakaoText;
  final String bulletinText;
  final String detailedText;

  static Future<void> show(
    BuildContext context, {
    required String kakaoText,
    required String bulletinText,
    required String detailedText,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => FractionallySizedBox(
        heightFactor: 0.82,
        child: ExportSheet(
          kakaoText: kakaoText,
          bulletinText: bulletinText,
          detailedText: detailedText,
        ),
      ),
    );
  }

  @override
  State<ExportSheet> createState() => _ExportSheetState();
}

class _ExportSheetState extends State<ExportSheet>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  String get _currentText => switch (_tabController.index) {
        0 => widget.kakaoText,
        1 => widget.bulletinText,
        _ => widget.detailedText,
      };

  Future<void> _copyCurrent() async {
    await Clipboard.setData(ClipboardData(text: _currentText));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('클립보드에 복사했습니다. 카카오톡·밴드·주보에 바로 붙여넣으세요.'),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.share_outlined),
              const SizedBox(width: 8),
              Text(
                '확정 성가표 내보내기',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const Spacer(),
              FilledButton.icon(
                onPressed: _copyCurrent,
                icon: const Icon(Icons.copy, size: 18),
                label: const Text('복사'),
              ),
            ],
          ),
          const SizedBox(height: 12),
          TabBar(
            controller: _tabController,
            onTap: (_) => setState(() {}),
            tabs: const [
              Tab(text: '카톡/밴드 공유'),
              Tab(text: '주보/번호판 표'),
              Tab(text: '상세 리포트'),
            ],
          ),
          const SizedBox(height: 12),
          Expanded(
            child: Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: cs.surfaceContainerHighest.withValues(alpha: 0.45),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: cs.outlineVariant),
              ),
              child: TabBarView(
                controller: _tabController,
                children: [
                  _SelectableOutput(text: widget.kakaoText),
                  _SelectableOutput(text: widget.bulletinText),
                  _SelectableOutput(text: widget.detailedText),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SelectableOutput extends StatelessWidget {
  const _SelectableOutput({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      child: SelectableText(
        text,
        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              fontFamily: 'monospace',
              height: 1.5,
            ),
      ),
    );
  }
}
