import 'dart:io';

import 'package:chant/chant.dart';
import 'package:chant_app/main.dart';
import 'package:chant_app/state/chant_controller.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path/path.dart' as p;

void main() {
  testWidgets('ChantApp loads bundled 697-song catalog and renders 4 Mass slots',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(1280, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final tempDir = Directory.systemTemp.createTempSync('chant_widget_test_');
    addTearDown(() => tempDir.deleteSync(recursive: true));

    final controller = ChantController(
      historyStore: SelectionHistoryStore(p.join(tempDir.path, 'history.json')),
      autoFetchOnline: false,
    );

    // Load bundled JSON assets on the real async event loop before pumping UI.
    await tester.runAsync(() => controller.initialize());

    await tester.pumpWidget(ChantApp(controller: controller));
    await tester.pumpAndSettle();

    // Verify bundled 1-year Daily Mass JSON loaded offline (398 days)
    expect(controller.massBundle.length, greaterThanOrEqualTo(365));
    expect(controller.isFromLocalBundle, isTrue);

    // Verify 12-year parish archive JSON loaded offline (624 Sundays)
    expect(controller.parishArchive.length, greaterThanOrEqualTo(600));
    expect(controller.useParishArchive, isTrue);
    expect(find.text('본당 3년주기 반영'), findsOneWidget);

    // Verify all 4 Mass slots are rendered with 4 candidates each.
    expect(find.textContaining('입당 성가 (후보 4곡)'), findsOneWidget);
    expect(find.textContaining('봉헌 성가 (후보 4곡)'), findsOneWidget);
    expect(find.textContaining('성체 성가 (후보 4곡)'), findsOneWidget);
    expect(find.textContaining('파견 성가 (후보 4곡)'), findsOneWidget);

    // Verify Lent rule validation catches Alleluia hymn #426.
    await tester.runAsync(
      () => controller.applyManualMass(
        DailyMassClient.fromManualInput(
          date: DateTime(2026, 3, 1),
          liturgicalTitle: '사순 제2주일',
          season: LiturgicalSeason.lent,
        ),
      ),
    );
    await tester.pumpAndSettle();

    final song426 = controller.repository!.findByNumber(426);
    expect(song426, isNotNull);
    final warnings = controller.validateSong(song426!);
    expect(
      warnings.any((w) => w.code == 'LENT_ALLELUIA_FORBIDDEN'),
      isTrue,
    );

    // Navigate to Search tab and verify search by Bible citation works.
    await tester.tap(find.text('성가 검색'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '요한 10,7-18');
    await tester.pumpAndSettle();
    expect(find.text('나는 착한 목자다'), findsOneWidget);

    // Navigate to Mass Ordinary tab.
    await tester.tap(find.text('장미사곡'));
    await tester.pumpAndSettle();
    expect(find.textContaining('황영삼 미사곡'), findsOneWidget);

    // Save current selection to history and verify it appears in History tab.
    await tester.runAsync(
      () => controller.saveCurrentToHistory(note: '테스트 저장'),
    );
    await tester.tap(find.text('선곡 이력'));
    await tester.pumpAndSettle();
    expect(find.text('사순 제2주일'), findsOneWidget);
    expect(find.text('📝 테스트 저장'), findsOneWidget);
  });

  testWidgets('ChantApp renders mobile NavigationBar layout without overflow',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    final tempDir = Directory.systemTemp.createTempSync('chant_mobile_test_');
    addTearDown(() => tempDir.deleteSync(recursive: true));

    final controller = ChantController(
      historyStore: SelectionHistoryStore(p.join(tempDir.path, 'history.json')),
      autoFetchOnline: false,
    );
    await tester.runAsync(() => controller.initialize());

    await tester.pumpWidget(ChantApp(controller: controller));
    await tester.pumpAndSettle();

    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.text('주일 선곡'), findsOneWidget);
    expect(find.text('성가 검색'), findsOneWidget);
    expect(find.text('장미사곡'), findsOneWidget);
    expect(find.text('이력'), findsOneWidget);
  });
}
