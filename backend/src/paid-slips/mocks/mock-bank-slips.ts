import { returnSlipDto } from '../dto/return-slip.dto';

export enum MockBankSlipScenario {
  SUCCESS = 'SUCCESS',
  ALREADY_PAID = 'ALREADY_PAID',
  EXPIRED = 'EXPIRED',
  INSUFFICIENT_BALANCE = 'INSUFFICIENT_BALANCE',
  NOT_FOUND = 'NOT_FOUND',
  SCHEDULED = 'SCHEDULED',
}

export interface MockBankSlip {
  scenario: MockBankSlipScenario;
  slip?: returnSlipDto;
}

export type FoundMockBankSlip = MockBankSlip & {
  slip: returnSlipDto;
};

export const MOCK_BANK_SLIP_CODES = {
  SUCCESS: '34191751243456787123041234560005199890000015000',
  ALREADY_PAID: '34191751243456787123041234560005199890000015001',
  EXPIRED: '34191751243456787123041234560005199890000015002',
  INSUFFICIENT_BALANCE: '34191751243456787123041234560005199890000015003',
  NOT_FOUND: '34191751243456787123041234560005199890000015004',
  SCHEDULED: '34191751243456787123041234560005199890000015005',
};

const DEFAULT_BANK_SLIP_DATA = {
  account: '1234567',
  agency: '0001',
  cpfOrCnpj: '12.345.678/0001-90',
  dateForExpirate: '31/12/2099',
  discount: 0,
  fees: 0,
  institution: 'Instituicao Financeira Mock',
  nameBank: 'Banco Mock',
  nameFantasy: 'Beneficiario Mock',
  penalty: 0,
  legalName: 'Beneficiario Mock LTDA',
};

function createMockSlip(
  barcode: string,
  value: number,
  overrides: Partial<returnSlipDto> = {},
): returnSlipDto {
  return {
    ...DEFAULT_BANK_SLIP_DATA,
    barcode,
    dateToOperation: '',
    dateToPay: '',
    nominalValue: value,
    valueToPay: value,
    ...overrides,
  };
}

export const MOCK_BANK_SLIPS: Record<string, MockBankSlip> = {
  [MOCK_BANK_SLIP_CODES.SUCCESS]: {
    scenario: MockBankSlipScenario.SUCCESS,
    slip: createMockSlip(MOCK_BANK_SLIP_CODES.SUCCESS, 150.75),
  },
  [MOCK_BANK_SLIP_CODES.ALREADY_PAID]: {
    scenario: MockBankSlipScenario.ALREADY_PAID,
    slip: createMockSlip(MOCK_BANK_SLIP_CODES.ALREADY_PAID, 150.75),
  },
  [MOCK_BANK_SLIP_CODES.EXPIRED]: {
    scenario: MockBankSlipScenario.EXPIRED,
    slip: createMockSlip(MOCK_BANK_SLIP_CODES.EXPIRED, 150.75, {
      dateForExpirate: '01/01/2024',
    }),
  },
  [MOCK_BANK_SLIP_CODES.INSUFFICIENT_BALANCE]: {
    scenario: MockBankSlipScenario.INSUFFICIENT_BALANCE,
    slip: createMockSlip(
      MOCK_BANK_SLIP_CODES.INSUFFICIENT_BALANCE,
      99999999.99,
    ),
  },
  [MOCK_BANK_SLIP_CODES.NOT_FOUND]: {
    scenario: MockBankSlipScenario.NOT_FOUND,
  },
  [MOCK_BANK_SLIP_CODES.SCHEDULED]: {
    scenario: MockBankSlipScenario.SCHEDULED,
    slip: createMockSlip(MOCK_BANK_SLIP_CODES.SCHEDULED, 150.75),
  },
};
