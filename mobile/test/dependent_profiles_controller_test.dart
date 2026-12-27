import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hospital_booking_mobile/features/auth/application/auth_controller.dart';
import 'package:hospital_booking_mobile/features/dependents/application/dependent_profiles_controller.dart';
import 'package:hospital_booking_mobile/features/dependents/data/dependent_profiles_repository.dart';
import 'package:hospital_booking_mobile/features/dependents/domain/dependent_profile.dart';

import 'helpers/fake_auth_controller.dart';

class _GatedRepository extends DependentProfilesRepository {
  _GatedRepository() : super(Dio());

  final createGate = Completer<DependentProfile>();

  @override
  Future<List<DependentProfile>> list() async => const [];

  @override
  Future<DependentProfile> create(DependentProfileDraft draft) =>
      createGate.future;
}

class _SlowRepository extends DependentProfilesRepository {
  _SlowRepository() : super(Dio());

  int calls = 0;

  @override
  Future<List<DependentProfile>> list() async {
    calls += 1;
    await Future<void>.delayed(const Duration(milliseconds: 5));
    return const [
      DependentProfile(
        id: 'd1',
        fullName: 'Người thân thử',
        relationship: DependentRelationship.child,
        hasBhyt: false,
      ),
    ];
  }
}

void main() {
  test(
    'lần đầu gọi tải: chờ xong là có danh sách, không gửi hai yêu cầu',
    () async {
      final repository = _SlowRepository();
      final container = ProviderContainer(
        overrides: [
          fakeAuthOverride,
          dependentProfilesRepositoryProvider.overrideWithValue(repository),
        ],
      );
      addTearDown(container.dispose);
      (container.read(authControllerProvider.notifier) as FakeAuthController)
          .signInAs('owner-a');

      await container.read(dependentProfilesControllerProvider.notifier).load();

      expect(
        container.read(dependentProfilesControllerProvider).items,
        hasLength(1),
      );
      expect(repository.calls, 1);
    },
  );

  test(
    'hồ sơ người thân lưu xong sau khi đổi tài khoản không chen vào danh sách người mới',
    () async {
      final repository = _GatedRepository();
      final container = ProviderContainer(
        overrides: [
          fakeAuthOverride,
          dependentProfilesRepositoryProvider.overrideWithValue(repository),
        ],
      );
      addTearDown(container.dispose);
      final auth =
          container.read(authControllerProvider.notifier) as FakeAuthController;
      auth.signInAs('owner-a');
      final sub = container.listen(
        dependentProfilesControllerProvider,
        (_, _) {},
      );
      addTearDown(sub.close);
      await Future<void>.delayed(Duration.zero);

      final saving = container
          .read(dependentProfilesControllerProvider.notifier)
          .create(
            const DependentProfileDraft(
              fullName: 'Người thân của A',
              relationship: DependentRelationship.child,
              hasBhyt: false,
            ),
          );
      auth.signInAs('owner-b');
      await Future<void>.delayed(Duration.zero);
      repository.createGate.complete(
        const DependentProfile(
          id: 'dependent-a',
          fullName: 'Người thân của A',
          relationship: DependentRelationship.child,
          hasBhyt: false,
        ),
      );

      expect(await saving, isNull);
      expect(
        container.read(dependentProfilesControllerProvider).items,
        isEmpty,
      );
    },
  );
}
