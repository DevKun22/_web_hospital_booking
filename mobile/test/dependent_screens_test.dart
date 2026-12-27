import 'package:hospital_booking_mobile/core/formatters/person_health.dart';
import 'package:hospital_booking_mobile/features/dependents/presentation/dependents_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/dependents/application/dependent_profiles_controller.dart';
import 'package:hospital_booking_mobile/features/dependents/domain/dependent_profile.dart';
import 'package:hospital_booking_mobile/features/dependents/presentation/dependent_detail_screen.dart';
import 'package:hospital_booking_mobile/features/dependents/presentation/dependent_add_screen.dart';

const _child = DependentProfile(
  id: 'd1',
  fullName: 'Nguyễn Bé An',
  relationship: DependentRelationship.child,
  hasBhyt: false,
);

class _Recorder extends DependentProfilesController {
  _Recorder(this.created, this.updated);

  final List<DependentProfileDraft> created;
  final List<Map<String, Object?>> updated;

  @override
  DependentProfilesState build() =>
      const DependentProfilesState(items: [_child], loaded: true);

  @override
  Future<DependentProfile?> create(DependentProfileDraft draft) async {
    created.add(draft);
    return _child;
  }

  @override
  Future<bool> updateFields(String id, Map<String, Object?> fields) async {
    updated.add(fields);
    return true;
  }
}

Future<void> _pump(
  WidgetTester tester,
  Widget screen,
  _Recorder recorder,
) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        dependentProfilesControllerProvider.overrideWith(() => recorder),
      ],
      child: MaterialApp(home: screen),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('thêm người thân: một phiếu, thiếu gì báo ngay, đủ mới lưu', (
    tester,
  ) async {
    final created = <DependentProfileDraft>[];
    await _pump(tester, const DependentAddScreen(), _Recorder(created, []));
    final save = find.byKey(const ValueKey('dependent-save'));

    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(created, isEmpty);
    expect(find.text('Chọn mối quan hệ.'), findsOneWidget);
    expect(find.text('Họ tên cần ít nhất 2 ký tự.'), findsOneWidget);
    expect(find.text('Cần xác nhận quyền này để lưu.'), findsOneWidget);

    await tester.tap(find.text('Con'));
    await tester.enterText(find.byType(TextFormField), 'Nguyễn Bé An');
    await tester.ensureVisible(find.text('Nữ'));
    await tester.tap(find.text('Nữ'));
    final consent = find.byKey(const ValueKey('dependent-consent'));
    await tester.ensureVisible(consent);
    await tester.tap(consent);
    await tester.pumpAndSettle();
    await tester.tap(save);
    await tester.pumpAndSettle();

    expect(created, hasLength(1));
    expect(created.single.fullName, 'Nguyễn Bé An');
    expect(created.single.relationship, DependentRelationship.child);
    expect(created.single.gender, 'FEMALE');
    expect(created.single.consentConfirmed, isTrue);
  });

  test('hồ sơ người thân nêu tuổi và đúng mục còn thiếu', () {
    expect(_child.missingInfo, ['ngày sinh', 'giới tính']);
    expect(_child.hasHealthConsent, isFalse);
    final today = DateTime(2026, 12, 27);
    expect(ageLabel('2019-12-28', today: today), '6 tuổi');
    expect(ageLabel('2019-12-27', today: today), '7 tuổi');
    expect(ageLabel('2026-02-01', today: today), 'Dưới 1 tuổi');
    expect(ageLabel(null), isNull);
  });

  testWidgets('danh sách nêu mục còn thiếu và cho đặt lịch', (tester) async {
    await _pump(tester, const DependentsScreen(), _Recorder([], []));
    expect(find.text('Thiếu ngày sinh, giới tính'), findsOneWidget);
    expect(find.text('Đặt lịch'), findsOneWidget);
    expect(find.text('Bổ sung'), findsOneWidget);
  });

  testWidgets('chi tiết: chạm một dòng chỉ gửi đúng trường vừa sửa', (
    tester,
  ) async {
    final updated = <Map<String, Object?>>[];
    await _pump(
      tester,
      const DependentDetailScreen(dependentId: 'd1'),
      _Recorder([], updated),
    );

    final row = find.byKey(const ValueKey('row-fullName'));
    await tester.tap(row);
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('edit-sheet-field')),
      'Nguyễn Bé Bình',
    );
    await tester.tap(find.byKey(const ValueKey('edit-sheet-save')));
    await tester.pumpAndSettle();

    expect(updated, [
      {'fullName': 'Nguyễn Bé Bình'},
    ]);
  });

  testWidgets('chi tiết: thêm thẻ BHYT gửi mã trong cùng một lần lưu', (
    tester,
  ) async {
    final updated = <Map<String, Object?>>[];
    await _pump(
      tester,
      const DependentDetailScreen(dependentId: 'd1'),
      _Recorder([], updated),
    );
    expect(find.text('Còn thiếu ngày sinh, giới tính'), findsOneWidget);

    final add = find.byKey(const ValueKey('insurance-edit'));
    await tester.scrollUntilVisible(
      add,
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(add);
    await tester.pumpAndSettle();
    await tester.tap(add);
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('insurance-code')),
      'DN4797912345678',
    );
    await tester.tap(find.byKey(const ValueKey('edit-sheet-save')));
    await tester.pumpAndSettle();

    expect(updated, [
      {
        'hasBHYT': true,
        'healthInsuranceCode': 'DN4797912345678',
        'registeredHospital': null,
      },
    ]);
  });
}
