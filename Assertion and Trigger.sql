-- Assertion
-- ALTER TABLE P2P_CONTRACT
-- ADD CONSTRAINT CHK_DIFFERENT_HOUSES
-- CHECK (SellerHouseID <> BuyerHouseID);

-- Triggers
-- DELIMITER $$

-- CREATE TRIGGER CHECK_SELLER
-- BEFORE INSERT ON P2P_CONTRACT
-- FOR EACH ROW
-- BEGIN
--     DECLARE v_valid INT;

--     SELECT COUNT(*) INTO v_valid
--     FROM HOUSEHOLD H
--     JOIN MICROGRID_METER M
--     ON H.HouseID = M.HouseID
--     WHERE H.HouseID = NEW.SellerHouseID
--     AND H.Role IN ('PROSUMER', 'BOTH')
--     AND M.MeterStatus = 'ACTIVE';

--     IF v_valid = 0 THEN
--         SIGNAL SQLSTATE '45000'
--         SET MESSAGE_TEXT = 'Seller must be a prosumer with an active meter';
--     END IF;
-- END $$

-- DELIMITER ;


-- SHOW CREATE TABLE P2P_CONTRACT;

-- SHOW TRIGGERS;

-- INSERT INTO P2P_CONTRACT
-- (SellerHouseID, BuyerHouseID, ContractDate, UnitsAgreed, PricePerUnit)
-- VALUES
-- (2, 3, '2026-02-05', 5.00, 5.00);
