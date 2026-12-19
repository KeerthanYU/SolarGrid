
-- USE solar_microgrid_db;

-- CREATE TABLE HOUSEHOLD (
--     HouseID INT AUTO_INCREMENT PRIMARY KEY,
--     OwnerName VARCHAR(100) NOT NULL,
--     Address VARCHAR(200) NOT NULL,
--     Role VARCHAR(20) NOT NULL,
--     CHECK (Role IN ('PROSUMER', 'CONSUMER', 'BOTH'))
-- );
-- DESC HOUSEHOLD;


-- CREATE TABLE MICROGRID_METER (
--     MeterID INT PRIMARY KEY AUTO_INCREMENT,
--     HouseID INT REFERENCES HOUSEHOLD(HouseID) ON DELETE CASCADE,
--     MeterNumber VARCHAR(30) UNIQUE NOT NULL,
--     InstallationDate DATE NOT NULL,
--     MeterStatus VARCHAR(20) DEFAULT 'ACTIVE'
--         CHECK (MeterStatus IN ('ACTIVE', 'INACTIVE', 'MAINTENANCE'))
-- );
-- DESC MICROGRID_METER;

USE solar_microgrid_db;

-- CREATE TABLE ENERGY_GENERATION (
--     GenerationID INT PRIMARY KEY AUTO_INCREMENT,
--     MeterID INT REFERENCES MICROGRID_METER(MeterID) ON DELETE CASCADE,
--     GenerationDate DATE NOT NULL,
--     UnitsGenerated DECIMAL(10,2) NOT NULL
--         CHECK (UnitsGenerated >= 0)
-- );

-- CREATE TABLE ENERGY_CONSUMPTION (
--     ConsumptionID INT PRIMARY KEY AUTO_INCREMENT,
--     MeterID INT REFERENCES MICROGRID_METER(MeterID) ON DELETE CASCADE,
--     ConsumptionDate DATE NOT NULL,
--     UnitsConsumed DECIMAL(10,2) NOT NULL
--         CHECK (UnitsConsumed >= 0)
-- );

-- CREATE TABLE P2P_CONTRACT (
--     ContractID INT PRIMARY KEY AUTO_INCREMENT,
--     SellerHouseID INT REFERENCES HOUSEHOLD(HouseID) ON DELETE SET NULL,
--     BuyerHouseID INT REFERENCES HOUSEHOLD(HouseID) ON DELETE SET NULL,
--     ContractDate DATE NOT NULL,
--     UnitsAgreed DECIMAL(10,2) NOT NULL
--         CHECK (UnitsAgreed > 0),
--     PricePerUnit DECIMAL(10,2) NOT NULL
--         CHECK (PricePerUnit > 0),
--     ContractStatus VARCHAR(20) DEFAULT 'ACTIVE'
--         CHECK (ContractStatus IN ('ACTIVE', 'COMPLETED', 'CANCELLED'))
-- );

-- CREATE TABLE MONTHLY_SETTLEMENT (
--     SettlementID INT PRIMARY KEY AUTO_INCREMENT,
--     ContractID INT REFERENCES P2P_CONTRACT(ContractID) ON DELETE CASCADE,
--     SettlementMonth VARCHAR(20) NOT NULL,
--     UnitsTransferred DECIMAL(10,2) NOT NULL
--         CHECK (UnitsTransferred >= 0),
--     SettlementStatus VARCHAR(20) DEFAULT 'PENDING'
--         CHECK (SettlementStatus IN ('PENDING', 'PAID', 'FAILED'))
-- );Triggers