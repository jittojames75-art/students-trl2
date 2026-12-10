from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('core', '0003_sharedrecord')]

    operations = [
        migrations.AddField(
            model_name='sharedrecord',
            name='is_deleted',
            field=models.BooleanField(default=False),
        ),
    ]
