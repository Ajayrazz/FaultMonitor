import { MigrationBuilder, ColumnDefinitions } from 'node-pg-migrate';

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumn('incidents', {
    superseded_by_incident_id: {
      type: 'integer',
      references: '"incidents"',
      onDelete: 'SET NULL',
      notNull: false,
    },
    boundary_candidate_pole_id: {
      type: 'varchar(100)',
      references: '"poles"',
      onDelete: 'SET NULL',
      notNull: false,
    }
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropColumn('incidents', 'boundary_candidate_pole_id');
  pgm.dropColumn('incidents', 'superseded_by_incident_id');
}
