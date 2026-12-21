def migrate(cr, version):
    # The Keeta app record is noupdate; point it at the new salary-sheet importer.
    cr.execute("""
        UPDATE rider_platform SET report_format = 'keeta_salary'
         WHERE id = (SELECT res_id FROM ir_model_data WHERE module = 'rider_erp' AND name = 'platform_keeta')
           AND report_format = 'none'
    """)
