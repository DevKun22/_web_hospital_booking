import 'package:hospital_booking_mobile/core/widgets/kun_mark.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:hospital_booking_mobile/app/navigation/booking_navigation.dart';
import 'package:hospital_booking_mobile/core/widgets/app_ui.dart';
import 'package:hospital_booking_mobile/features/home/domain/home_content.dart';
import 'package:hospital_booking_mobile/core/design/app_colors.dart';

class SupportIntro extends StatelessWidget {
  const SupportIntro({super.key});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(AppSpacing.lg),
    decoration: BoxDecoration(
      gradient: LinearGradient(
        colors: [AppPalette.heroDeep, AppPalette.heroMid],
      ),
      borderRadius: BorderRadius.circular(AppRadius.xl),
    ),
    child: Row(
      children: [
        Container(
          width: 52,
          height: 52,
          decoration: BoxDecoration(
            color: AppPalette.onHeroFaint,
            borderRadius: BorderRadius.circular(AppRadius.lg),
          ),
          child: const Icon(
            Icons.support_agent_outlined,
            color: AppPalette.onHero,
            size: 28,
          ),
        ),
        const SizedBox(width: AppSpacing.md),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Bạn cần hỗ trợ gì?',
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  color: AppPalette.onHero,
                  fontWeight: AppFontWeight.strong,
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                'Chọn đúng kênh để được hỗ trợ nhanh và an toàn.',
                style: Theme.of(
                  context,
                ).textTheme.bodyMedium?.copyWith(color: AppPalette.onHeroMuted),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class EmergencySupportCard extends StatelessWidget {
  const EmergencySupportCard({
    super.key,
    required this.phoneNumber,
    required this.onCall,
  });

  final String? phoneNumber;
  final ValueChanged<String> onCall;

  @override
  Widget build(BuildContext context) => Container(
    key: const Key('support-emergency-card'),
    padding: const EdgeInsets.all(AppSpacing.md),
    decoration: BoxDecoration(
      color: context.colors.dangerContainer,
      border: Border.all(color: context.colors.danger),
      borderRadius: BorderRadius.circular(AppRadius.xl),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            CircleAvatar(
              backgroundColor: context.colors.danger,
              foregroundColor: AppPalette.onHero,
              child: Icon(Icons.emergency_outlined),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Cấp cứu khẩn cấp 24/7',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontWeight: AppFontWeight.strong,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.hair),
                  Text(
                    phoneNumber ?? 'Chưa có số cấp cứu',
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      color: context.colors.danger,
                      fontWeight: AppFontWeight.strong,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        const Text(
          'Nếu người khám khó thở, bất tỉnh hoặc có dấu hiệu nguy hiểm, hãy liên hệ cấp cứu ngay.',
        ),
        const SizedBox(height: AppSpacing.md),
        FilledButton.icon(
          key: const Key('support-emergency-call-button'),
          style: FilledButton.styleFrom(backgroundColor: context.colors.danger),
          onPressed: phoneNumber == null ? null : () => onCall(phoneNumber!),
          icon: const Icon(Icons.phone_in_talk_outlined),
          label: const Text('Mở trình gọi cấp cứu'),
        ),
      ],
    ),
  );
}

class SupportOptions extends StatelessWidget {
  const SupportOptions({
    super.key,
    required this.hotline,
    required this.address,
    required this.workingHours,
    required this.mapUrl,
    required this.onCall,
    required this.onOpenMap,
  });

  final String? hotline;
  final String? address;
  final String? workingHours;
  final String? mapUrl;
  final ValueChanged<String> onCall;
  final VoidCallback onOpenMap;

  @override
  Widget build(BuildContext context) {
    final locationDetails = [
      address,
      workingHours,
    ].whereType<String>().join(' · ');
    return Card(
      margin: EdgeInsets.zero,
      child: Column(
        children: [
          SupportOptionTile(
            key: const Key('support-hotline-option'),
            icon: const Icon(Icons.phone_in_talk_outlined),
            title: 'Tổng đài hỗ trợ',
            subtitle: hotline ?? 'Chưa có số tổng đài',
            onTap: hotline == null ? null : () => onCall(hotline!),
          ),
          if (mapUrl != null || address != null) ...[
            const Divider(height: 1, indent: 68),
            SupportOptionTile(
              key: const Key('support-location-option'),
              icon: const Icon(Icons.map_outlined),
              title: 'Đường đến cơ sở khám',
              subtitle: locationDetails.isEmpty
                  ? 'Mở vị trí cơ sở khám'
                  : locationDetails,
              onTap: onOpenMap,
            ),
          ],
          const Divider(height: 1, indent: 68),
          SupportOptionTile(
            key: const Key('support-chatbot-option'),
            icon: const KunMark(),
            title: 'Trợ lý đặt lịch 24/7',
            subtitle: 'Tìm chuyên khoa, bác sĩ và lịch trống',
            onTap: () => context.push('/chatbot'),
          ),
          const Divider(height: 1, indent: 68),
          SupportOptionTile(
            key: const Key('support-booking-option'),
            icon: const Icon(Icons.calendar_month_outlined),
            title: 'Đặt lịch khám',
            subtitle: 'Chọn lịch khám phù hợp với nhu cầu',
            onTap: () => openBookingFromCurrentRoute(context, '/booking'),
          ),
        ],
      ),
    );
  }
}

class SupportOptionTile extends StatelessWidget {
  const SupportOptionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
    super.key,
  });

  final Widget icon;
  final String title;
  final String subtitle;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => ListTile(
    onTap: onTap,
    contentPadding: const EdgeInsets.symmetric(
      horizontal: AppSpacing.md,
      vertical: AppSpacing.xxs,
    ),
    leading: Container(
      width: 42,
      height: 42,
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.primaryContainer,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Center(
        child: IconTheme.merge(
          data: IconThemeData(color: context.colors.primary),
          child: icon,
        ),
      ),
    ),
    title: Text(
      title,
      style: const TextStyle(fontWeight: AppFontWeight.strong),
    ),
    subtitle: Text(subtitle),
    trailing: onTap == null
        ? const Icon(Icons.info_outline)
        : const Icon(Icons.chevron_right_outlined),
  );
}

class FaqSection extends StatelessWidget {
  const FaqSection({super.key, required this.items, required this.isLoading});

  final List<HomeFaq> items;
  final bool isLoading;

  @override
  Widget build(BuildContext context) {
    if (isLoading && items.isEmpty) {
      return const AppLoadingSkeleton(height: 140);
    }
    if (items.isEmpty) {
      return const AppEmptyState(
        icon: Icons.help_outline_outlined,
        title: 'Chưa có câu hỏi hướng dẫn',
        message: 'Kéo xuống để tải lại nội dung hỗ trợ từ cơ sở khám.',
      );
    }

    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
        child: Column(
          children: [
            for (var index = 0; index < items.length; index++) ...[
              ExpansionTile(
                key: ValueKey('support-faq-${items[index].id}'),
                shape: const Border(),
                collapsedShape: const Border(),
                title: Text(
                  items[index].question,
                  style: const TextStyle(fontWeight: AppFontWeight.strong),
                ),
                childrenPadding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  0,
                  AppSpacing.md,
                  AppSpacing.md,
                ),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: [Text(items[index].answer)],
              ),
              if (index < items.length - 1)
                const Divider(height: 1, indent: 16, endIndent: 16),
            ],
          ],
        ),
      ),
    );
  }
}

class MedicalDisclaimer extends StatelessWidget {
  const MedicalDisclaimer({super.key});

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Icon(
        Icons.verified_user_outlined,
        size: 18,
        color: Theme.of(context).colorScheme.onSurfaceVariant,
      ),
      const SizedBox(width: AppSpacing.xs),
      Expanded(
        child: Text(
          'Trợ lý và nội dung hướng dẫn không thay thế chẩn đoán y khoa. Với tình trạng khẩn cấp, hãy gọi cấp cứu.',
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
      ),
    ],
  );
}
