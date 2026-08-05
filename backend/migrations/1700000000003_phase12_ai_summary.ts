import { MigrationBuilder, ColumnDefinitions } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns('incidents', {
    cached_summary: {
      type: 'text',
      notNull: false,
    },
    cached_summary_source: {
      type: 'varchar(50)',
      notNull: false,
    },
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropColumns('incidents', ['cached_summary', 'cached_summary_source']);
}
