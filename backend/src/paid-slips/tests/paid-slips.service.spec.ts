import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaidSlipsService } from '../paid-slips.service';
import { PaidSlip } from '../entities/paid-slip.entity';
import { SlipPendent } from '../entities/slipPendent.entity';
import { TransactionService } from '@/src/transaction/transaction.service';
import { WalletService } from '@/src/wallet/wallet.service';
import { UserService } from '@/src/user/user.service';
import { MOCK_BANK_SLIP_CODES } from '../mocks/mock-bank-slips';
import { transactionType } from '@/src/transaction/enum/transactionType';
import { CreatePaidSlipDto } from '../dto/create-paid-slip.dto';

describe('PaidSlipsService', () => {
  let service: PaidSlipsService;
  let paidSlipRepository: jest.Mocked<Repository<PaidSlip>>;
  let slipPendentRepository: jest.Mocked<Repository<SlipPendent>>;
  let transactionService: jest.Mocked<TransactionService>;
  let walletService: jest.Mocked<WalletService>;

  const walletId = '550e8400-e29b-41d4-a716-446655440000';
  const transactionPassword = 'senha criptografada';

  const createPaidSlipDto = (
    barcode = MOCK_BANK_SLIP_CODES.SUCCESS,
  ): CreatePaidSlipDto => ({
    barcode,
    name: 'Joao Silva',
    transactionPassword,
    value: 1,
    walletId,
  });

  beforeEach(async () => {
    const paidSlipRepositoryMock = {
      create: jest.fn((data) => ({ id: 'paid-slip-id', ...data })),
      save: jest.fn(async (data) => data),
      findOne: jest.fn().mockResolvedValue(null),
    };

    const slipPendentRepositoryMock = {
      create: jest.fn((data) => ({ id: 'slip-pendent-id', ...data })),
      save: jest.fn(async (data) => data),
      find: jest.fn(),
      findOne: jest.fn().mockResolvedValue(null),
    };

    const transactionServiceMock = {
      signTransaction: jest.fn().mockResolvedValue(undefined),
      isSufficientBalanceAndCheckTransactionValue: jest.fn(),
      create: jest.fn().mockResolvedValue({
        message: 'Transação efetuada com sucesso',
      }),
    };

    const walletServiceMock = {
      findOne: jest.fn().mockResolvedValue({
        id: walletId,
        currentAccount: {
          balance: 1000,
        },
      }),
    };

    const userServiceMock = {
      extractUserIdFromToken: jest.fn().mockReturnValue('user-id'),
      findOneByOrFail: jest.fn().mockResolvedValue({
        wallet: {
          id: walletId,
        },
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaidSlipsService,
        {
          provide: getRepositoryToken(PaidSlip),
          useValue: paidSlipRepositoryMock,
        },
        {
          provide: getRepositoryToken(SlipPendent),
          useValue: slipPendentRepositoryMock,
        },
        {
          provide: TransactionService,
          useValue: transactionServiceMock,
        },
        {
          provide: WalletService,
          useValue: walletServiceMock,
        },
        {
          provide: UserService,
          useValue: userServiceMock,
        },
      ],
    }).compile();

    service = module.get<PaidSlipsService>(PaidSlipsService);
    paidSlipRepository = module.get(getRepositoryToken(PaidSlip));
    slipPendentRepository = module.get(getRepositoryToken(SlipPendent));
    transactionService = module.get(TransactionService);
    walletService = module.get(WalletService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findBankSlip', () => {
    it('deve consultar boleto mockado com sucesso', async () => {
      const result = await service.findBankSlip(MOCK_BANK_SLIP_CODES.SUCCESS);

      expect(result.message).toBe('Boleto achado com sucesso');
      expect(result.data).toEqual(
        expect.objectContaining({
          barcode: MOCK_BANK_SLIP_CODES.SUCCESS,
          nominalValue: 150.75,
          valueToPay: 150.75,
        }),
      );
      expect(paidSlipRepository.findOne).not.toHaveBeenCalled();
      expect(slipPendentRepository.findOne).not.toHaveBeenCalled();
    });

    it('deve lançar conflito para boleto ja pago', async () => {
      await expect(
        service.findBankSlip(MOCK_BANK_SLIP_CODES.ALREADY_PAID),
      ).rejects.toThrow('Boleto ja esta pago');
    });

    it('deve lançar conflito para boleto expirado', async () => {
      await expect(
        service.findBankSlip(MOCK_BANK_SLIP_CODES.EXPIRED),
      ).rejects.toThrow('Boleto expirado!');
    });

    it('deve lançar not found para boleto nao encontrado', async () => {
      await expect(
        service.findBankSlip(MOCK_BANK_SLIP_CODES.NOT_FOUND),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve lançar conflito para codigo invalido', async () => {
      await expect(service.findBankSlip('codigo-invalido')).rejects.toThrow(
        'Codigo invalido',
      );
    });
  });

  describe('create', () => {
    it('deve pagar boleto com sucesso chamando transacao e salvando pagamento', async () => {
      jest.spyOn(service, 'isBusinessDay').mockReturnValue(true);

      const result = await service.create(createPaidSlipDto());

      expect(walletService.findOne).toHaveBeenCalledWith(walletId);
      expect(transactionService.signTransaction).toHaveBeenCalledWith(
        transactionPassword,
      );
      expect(
        transactionService.isSufficientBalanceAndCheckTransactionValue,
      ).toHaveBeenCalledWith(1000, 150.75);
      expect(transactionService.create).toHaveBeenCalledWith({
        description: 'Boleto',
        name: 'Joao Silva',
        transactionsPassword: transactionPassword,
        type: transactionType.DEBIT,
        value: 150.75,
        walletId,
      });
      expect(paidSlipRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          barcode: MOCK_BANK_SLIP_CODES.SUCCESS,
          value: 150.75,
        }),
      );
      expect(paidSlipRepository.save).toHaveBeenCalled();
      expect(slipPendentRepository.save).not.toHaveBeenCalled();
      expect(result).toEqual({
        data: expect.objectContaining({
          barcode: MOCK_BANK_SLIP_CODES.SUCCESS,
        }),
        message: 'Pagamento concluido com sucesso!',
      });
    });

    it('deve manter sucesso mesmo quando o boleto ja existe na base', async () => {
      jest.spyOn(service, 'isBusinessDay').mockReturnValue(true);
      paidSlipRepository.findOne.mockResolvedValueOnce({
        id: 'paid-slip-id',
        barcode: MOCK_BANK_SLIP_CODES.SUCCESS,
      });

      const result = await service.create(createPaidSlipDto());

      expect(transactionService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          value: 150.75,
          walletId,
        }),
      );
      expect(paidSlipRepository.create).not.toHaveBeenCalled();
      expect(paidSlipRepository.save).not.toHaveBeenCalled();
      expect(result).toEqual({
        data: {
          id: 'paid-slip-id',
          barcode: MOCK_BANK_SLIP_CODES.SUCCESS,
        },
        message: 'Pagamento concluido com sucesso!',
      });
    });

    it('deve impedir pagamento por saldo insuficiente sem salvar boleto', async () => {
      transactionService.isSufficientBalanceAndCheckTransactionValue.mockImplementation(
        () => {
          throw new BadRequestException('Saldo insuficiente');
        },
      );

      await expect(
        service.create(
          createPaidSlipDto(MOCK_BANK_SLIP_CODES.INSUFFICIENT_BALANCE),
        ),
      ).rejects.toThrow(BadRequestException);

      expect(
        transactionService.isSufficientBalanceAndCheckTransactionValue,
      ).toHaveBeenCalledWith(1000, 99999999.99);
      expect(transactionService.create).not.toHaveBeenCalled();
      expect(paidSlipRepository.save).not.toHaveBeenCalled();
      expect(slipPendentRepository.save).not.toHaveBeenCalled();
    });

    it('deve salvar boleto pendente no cenario agendado', async () => {
      const result = await service.create(
        createPaidSlipDto(MOCK_BANK_SLIP_CODES.SCHEDULED),
      );

      expect(transactionService.create).not.toHaveBeenCalled();
      expect(paidSlipRepository.save).not.toHaveBeenCalled();
      expect(slipPendentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          barcode: MOCK_BANK_SLIP_CODES.SCHEDULED,
          value: 150.75,
        }),
      );
      expect(slipPendentRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          barcode: MOCK_BANK_SLIP_CODES.SCHEDULED,
        }),
      );
      expect(result).toEqual({
        message: 'Pagamento aguardando compensação',
      });
    });
  });
});
