import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/booking/presentation/widgets/booking_person_picker.dart';
import 'package:hospital_booking_mobile/features/dependents/domain/dependent_profile.dart';

const _child = DependentProfile(
  id: 'd1',
  fullName: 'Người Thân Có Tên Rất Dài Để Thử Xuống Dòng',
  relationship: DependentRelationship.child,
  hasBhyt: false,
);

void main() {
  final log = <String>[];

  Future<void> pump(
    WidgetTester tester, {
    bool signedIn = true,
    List<DependentProfile> people = const [],
    String? selectedId,
    bool loading = false,
    bool failed = false,
  }) async {
    log.clear();
    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(1.8)),
          child: Scaffold(
            body: SingleChildScrollView(
              child: BookingPersonPicker(
                signedIn: signedIn,
                selfName: 'Chủ Tài Khoản',
                people: people,
                selectedId: selectedId,
                loading: loading,
                failed: failed,
                enabled: true,
                onSelf: () => log.add('self'),
                onPerson: (person) => log.add(person.id),
                onAdd: () => log.add('add'),
                onRetry: () => log.add('retry'),
                onSignInNotice: () => log.add('sign-in'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    expect(tester.takeException(), isNull);
  }

  testWidgets('bày sẵn từng người thân, bấm là chọn', (tester) async {
    await pump(tester, people: const [_child], selectedId: 'd1');
    expect(find.byIcon(Icons.check_circle_outlined), findsOneWidget);
    await tester.tap(find.byKey(const Key('booking-person-d1')));
    await tester.tap(find.byKey(const Key('booking-person-self')));
    await tester.tap(find.byKey(const Key('booking-person-add')));
    expect(log, ['d1', 'self', 'add']);
  });

  testWidgets('đang tải hay mất mạng thì không nói là chưa có hồ sơ', (
    tester,
  ) async {
    await pump(tester, loading: true);
    expect(find.text('Đang tải hồ sơ người thân...'), findsOneWidget);
    expect(find.text('Thêm người thân'), findsNothing);

    await pump(tester, failed: true);
    expect(find.text('Chưa tải được hồ sơ người thân'), findsOneWidget);
    await tester.tap(find.text('Thử lại'));
    expect(log, ['retry']);
  });

  testWidgets('chưa có ai thì mời thêm; chưa đăng nhập thì nói cần đăng nhập', (
    tester,
  ) async {
    await pump(tester);
    expect(find.text('Tạo một lần, lần sau chọn nhanh'), findsOneWidget);

    await pump(tester, signedIn: false);
    await tester.tap(find.byKey(const Key('booking-person-sign-in')));
    expect(log, ['sign-in']);
  });
}
