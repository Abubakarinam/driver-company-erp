"""Car rent is removed from the system (the company owns its cars).

Ledger entries are never deleted: any posted car rent entry is kept as an "Other deduction" so balances
do not change.
"""


def migrate(cr, version):
    cr.execute("""
        UPDATE rider_transaction
           SET type = 'other_deduction',
               description = 'Car rent' || COALESCE(': ' || description, '')
         WHERE type = 'car_rent'
    """)
