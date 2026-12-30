const { query } = require('../../config/db');

async function migrate() {
  console.log('>>> Running Wallet Ledger & Phone Number Orders Migration (MySQL)...');

  // 1. Wallets table (stores integer paise for exact financial precision)
  await query(`
    CREATE TABLE IF NOT EXISTS wallets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      organization_id INT NOT NULL UNIQUE,
      user_id INT NULL,
      balance_paise BIGINT NOT NULL DEFAULT 0,
      reserved_paise BIGINT NOT NULL DEFAULT 0,
      currency VARCHAR(10) NOT NULL DEFAULT 'INR',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_wallets_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  console.log('✓ wallets table ensured');

  // Seed wallets from credit_wallets if not present
  const existingWallets = await query('SELECT organization_id FROM wallets');
  const existingOrgIds = new Set(existingWallets.map((w) => w.organization_id));

  const creditWallets = await query('SELECT * FROM credit_wallets');
  for (const cw of creditWallets) {
    if (!existingOrgIds.has(cw.organization_id)) {
      const balancePaise = Math.round(Number(cw.balance || 0) * 100);
      await query(
        `INSERT IGNORE INTO wallets (organization_id, balance_paise, reserved_paise, currency)
         VALUES (?, ?, 0, 'INR')`,
        [cw.organization_id, balancePaise]
      );
      console.log(`✓ seeded wallet for organization ${cw.organization_id} with ${balancePaise} paise (₹${cw.balance})`);
    }
  }

  // 2. Wallet Transactions table (Append-only Financial Ledger)
  await query(`
    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      wallet_id INT NOT NULL,
      organization_id INT NOT NULL,
      user_id INT NULL,
      amount_paise BIGINT NOT NULL,
      type VARCHAR(50) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'completed',
      reference VARCHAR(120) NOT NULL UNIQUE,
      balance_after_paise BIGINT NOT NULL,
      description TEXT NULL,
      metadata JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_wallet_txns_wallet_id (wallet_id),
      INDEX idx_wallet_txns_org_id (organization_id),
      INDEX idx_wallet_txns_created_at (created_at),
      CONSTRAINT fk_wallet_txns_wallet FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE CASCADE,
      CONSTRAINT fk_wallet_txns_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  console.log('✓ wallet_transactions table ensured');

  // 3. Razorpay Orders table
  await query(`
    CREATE TABLE IF NOT EXISTS razorpay_orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id VARCHAR(100) NOT NULL UNIQUE,
      organization_id INT NOT NULL,
      user_id INT NULL,
      amount_paise BIGINT NOT NULL,
      currency VARCHAR(10) NOT NULL DEFAULT 'INR',
      status VARCHAR(30) NOT NULL DEFAULT 'created',
      receipt VARCHAR(100) NULL,
      payment_id VARCHAR(100) NULL,
      signature VARCHAR(255) NULL,
      webhook_payload JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_razorpay_orders_org_id (organization_id),
      CONSTRAINT fk_rzp_orders_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  console.log('✓ razorpay_orders table ensured');

  // 4. Number Orders table (Tracks State Machine for number buying)
  await query(`
    CREATE TABLE IF NOT EXISTS number_orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id VARCHAR(100) NOT NULL UNIQUE,
      organization_id INT NOT NULL,
      user_id INT NULL,
      phone_number VARCHAR(50) NOT NULL,
      provider VARCHAR(30) NOT NULL DEFAULT 'vobiz',
      carrier_item_id VARCHAR(100) NULL,
      carrier_order_id VARCHAR(100) NULL,
      number_type VARCHAR(30) DEFAULT 'local',
      region VARCHAR(100) NULL,
      setup_fee_paise BIGINT NOT NULL DEFAULT 0,
      monthly_fee_paise BIGINT NOT NULL DEFAULT 0,
      markup_paise BIGINT NOT NULL DEFAULT 0,
      total_charged_paise BIGINT NOT NULL,
      provider_cost_paise BIGINT NOT NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'CREATED',
      error_message TEXT NULL,
      carrier_result JSON NULL,
      assigned_employee_id INT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_number_orders_org_id (organization_id),
      INDEX idx_number_orders_phone (phone_number),
      CONSTRAINT fk_number_orders_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  console.log('✓ number_orders table ensured');

  // 5. Provider Balance Snapshots table
  await query(`
    CREATE TABLE IF NOT EXISTS provider_balance_snapshots (
      id INT AUTO_INCREMENT PRIMARY KEY,
      provider VARCHAR(30) NOT NULL DEFAULT 'vobiz',
      reported_balance DECIMAL(12, 2) NOT NULL,
      available_balance DECIMAL(12, 2) NOT NULL,
      currency VARCHAR(10) NOT NULL DEFAULT 'INR',
      is_live TINYINT(1) NOT NULL DEFAULT 1,
      raw_response JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_prov_snap_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  console.log('✓ provider_balance_snapshots table ensured');

  // 6. Platform Financial Settings (markup, safety threshold, etc.)
  await query(`
    CREATE TABLE IF NOT EXISTS platform_financial_settings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      \`key\` VARCHAR(100) NOT NULL UNIQUE,
      value VARCHAR(255) NOT NULL,
      description TEXT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const defaultSettings = [
    { key: 'phone_markup_inr', value: '100', description: 'Platform markup added to number setup/purchase fee in INR' },
    { key: 'provider_safety_reserve_inr', value: '50', description: 'Minimum admin carrier balance to retain as reserve' },
    { key: 'min_deposit_inr', value: '100', description: 'Minimum wallet deposit amount in INR' },
    { key: 'max_deposit_inr', value: '100000', description: 'Maximum wallet deposit amount in INR' },
    { key: 'allow_low_balance_orders', value: 'false', description: 'Block purchases if provider balance is below safety reserve' },
  ];

  for (const s of defaultSettings) {
    await query(
      `INSERT IGNORE INTO platform_financial_settings (\`key\`, value, description)
       VALUES (?, ?, ?)`,
      [s.key, s.value, s.description]
    );
  }
  console.log('✓ platform_financial_settings ensured');

  console.log('>>> Wallet ledger migration completed!');
}

module.exports = { migrate };

if (require.main === module) {
  migrate().then(() => process.exit(0)).catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}
