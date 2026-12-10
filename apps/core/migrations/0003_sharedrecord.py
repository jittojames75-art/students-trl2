from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('core', '0002_organization_customizations_organization_subname_and_more')]

    operations = [
        migrations.CreateModel(
            name='SharedRecord',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('organization_key', models.CharField(db_index=True, default='default', max_length=64)),
                ('collection', models.CharField(db_index=True, max_length=64)),
                ('record_id', models.CharField(max_length=255)),
                ('data', models.JSONField(default=dict)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={'ordering': ['collection', 'record_id']},
        ),
        migrations.AddConstraint(
            model_name='sharedrecord',
            constraint=models.UniqueConstraint(fields=('organization_key', 'collection', 'record_id'), name='unique_shared_record'),
        ),
    ]
