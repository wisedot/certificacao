import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class DropUserDeviceToken1750617600000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('tb_user');
    const column = table?.findColumnByName('usr_st_device_token');

    if (column) {
      await queryRunner.dropColumn('tb_user', 'usr_st_device_token');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('tb_user');
    const column = table?.findColumnByName('usr_st_device_token');

    if (!column) {
      await queryRunner.addColumn(
        'tb_user',
        new TableColumn({
          name: 'usr_st_device_token',
          type: 'varchar',
          length: '142',
          isNullable: true,
        }),
      );
    }
  }
}
