-- INSERT INTO HOUSEHOLD (OwnerName, Address, Role)
-- VALUES
-- ('Rahul Sharma', 'Whitefield, Bangalore', 'PROSUMER'),
-- ('Ananya Rao', 'Marathahalli, Bangalore', 'CONSUMER'),
-- ('Kiran Kumar', 'KR Puram, Bangalore', 'PROSUMER'),
-- ('Priya Nair', 'Mahadevapura, Bangalore', 'CONSUMER'),
-- ('Arjun Reddy', 'Brookefield, Bangalore', 'BOTH');

-- INSERT INTO MICROGRID_METER
-- (HouseID, MeterNumber, InstallationDate, MeterStatus)
-- VALUES
-- (1, 'MTR1001', '2026-01-10', 'ACTIVE'),
-- (2, 'MTR1002', '2026-01-12', 'ACTIVE'),
-- (3, 'MTR1003', '2026-01-15', 'ACTIVE'),
-- (4, 'MTR1004', '2026-01-18', 'ACTIVE'),
-- (5, 'MTR1005', '2026-01-20', 'ACTIVE');

-- INSERT INTO ENERGY_GENERATION(MeterID, GenerationDate, UnitsGenerated)
-- VALUES(1, '2026-02-01', 15.50),
-- (1, '2026-02-02', 18.00),
-- (3, '2026-02-01', 20.00),
-- (3, '2026-02-02', 17.50),
-- (5, '2026-02-01', 12.00);

-- INSERT INTO ENERGY_CONSUMPTION(MeterID, ConsumptionDate, UnitsConsumed)
-- VALUES(1, '2026-02-01', 8.00),
-- (2, '2026-02-01', 14.00),
-- (3, '2026-02-01', 9.00),
-- (4, '2026-02-01', 16.00),
-- (5, '2026-02-01', 10.00);

-- INSERT INTO P2P_CONTRACT(SellerHouseID, BuyerHouseID, ContractDate, UnitsAgreed, PricePerUnit, ContractStatus)
-- VALUES(1, 2, '2026-02-01', 10.00, 5.00, 'ACTIVE'),
-- (3, 4, '2026-02-01', 12.00, 5.50, 'COMPLETED'),
-- (5, 2, '2026-02-02', 5.00, 4.50, 'ACTIVE');

-- INSERT INTO MONTHLY_SETTLEMENT(ContractID, SettlementMonth, UnitsTransferred, SettlementStatus)
-- VALUES(1, 'February 2026', 8.00, 'PENDING'),
-- (2, 'February 2026', 12.00, 'PAID'),
-- (3, 'February 2026', 5.00, 'PENDING');