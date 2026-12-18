import 'package:flutter_test/flutter_test.dart';
import 'package:sayac_atolyesi/main.dart';

void main() {
  testWidgets('sayaç sıfırdan başlar ve artırılır', (tester) async {
    await tester.pumpWidget(const CounterApp());
    expect(find.text('0'), findsOneWidget);
    await tester.tap(find.byTooltip('Artır'));
    await tester.pump();
    expect(find.text('1'), findsOneWidget);
  });
}
