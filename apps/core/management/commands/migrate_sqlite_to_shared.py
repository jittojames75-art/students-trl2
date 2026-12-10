from django.apps import apps
from django.core.management.base import BaseCommand, CommandError
from django.db import connections, transaction


class Command(BaseCommand):
    help = 'Copy existing business rows from local SQLite into DATABASE_URL without deleting or replacing anything.'

    def add_arguments(self, parser):
        parser.add_argument('--confirm', action='store_true', help='Perform the insert-only copy (default is a read-only preview).')
        parser.add_argument('--source', default='legacy_sqlite', help='Django database alias to read from.')
        parser.add_argument('--target', default='default', help='Django database alias to copy into.')

    def handle(self, *args, **options):
        source_alias, target_alias = options['source'], options['target']
        if source_alias == target_alias:
            raise CommandError('Source and target database aliases must be different.')
        source = connections[source_alias]
        target = connections[target_alias]
        if source.settings_dict['ENGINE'] != 'django.db.backends.sqlite3':
            raise CommandError(f'{source_alias} must point to the legacy SQLite database.')
        if target.settings_dict['ENGINE'] == 'django.db.backends.sqlite3':
            raise CommandError('Target must be a shared database (PostgreSQL), not SQLite.')

        labels = {'auth.user', 'core.organization', 'core.userprofile', 'programs.program',
                  'programs.module', 'programs.submodule', 'students.student',
                  'students.installment', 'students.paymentreceipt', 'students.studentfeedback',
                  'attendance.attendancerecord', 'communications.emailtemplate', 'communications.emaillog'}
        models = [m for m in apps.get_models() if m._meta.label_lower in labels]
        plans = []
        for model in models:
            source_rows = list(model._default_manager.using(source_alias).all().iterator())
            source_pks = [obj.pk for obj in source_rows]
            existing_pks = set(model._default_manager.using(target_alias).filter(pk__in=source_pks).values_list('pk', flat=True)) if source_pks else set()
            missing = [obj for obj in source_rows if obj.pk not in existing_pks]
            plans.append((model, source_rows, missing))

        preview = ', '.join(f'{model._meta.label}: {len(missing)} to copy / {len(rows)} source'
                            for model, rows, missing in plans)
        if not options['confirm']:
            self.stdout.write('Read-only preview (no rows changed): ' + preview)
            self.stdout.write('After checking the counts, rerun with --confirm to insert only missing primary keys.')
            return

        with transaction.atomic(using=target_alias):
            for model, _rows, missing in plans:
                if not missing:
                    continue
                fields = [field.attname for field in model._meta.concrete_fields if not field.primary_key or field.name == model._meta.pk.name]
                copies = [model(**{name: getattr(obj, name) for name in fields}) for obj in missing]
                model._default_manager.using(target_alias).bulk_create(copies, batch_size=500, ignore_conflicts=True)

        # Confirm primary keys landed; rows blocked by a different unique constraint
        # are reported, and remain untouched in the source SQLite database.
        results = []
        for model, _rows, missing in plans:
            if not missing:
                continue
            copied = model._default_manager.using(target_alias).filter(pk__in=[obj.pk for obj in missing]).count()
            results.append(f'{model._meta.label}: {copied}/{len(missing)} copied')
        self.stdout.write(self.style.SUCCESS('Insert-only migration complete: ' + ', '.join(results)))
        self.stdout.write('The SQLite source was not modified. Review any short counts for conflicting unique values.')
