import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreatePaidSlipDto } from './dto/create-paid-slip.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { PaidSlip } from '@/src/paid-slips/entities/paid-slip.entity';
import { Repository } from 'typeorm';
import { CreateTransactionDto } from '@/src/transaction/dto/create-transaction.dto';
import { transactionType } from '@/src/transaction/enum/transactionType';
import { TransactionService } from '@/src/transaction/transaction.service';
import { returnSlipDto } from '@/src/paid-slips/dto/return-slip.dto';
import { SlipPendent } from '@/src/paid-slips/entities/slipPendent.entity';
import ehDiaUtil from 'eh-dia-util-slim';
import { WalletService } from '@/src/wallet/wallet.service';
import { Wallet } from '@/src/wallet/entities/wallet.entity';
import { UserService } from '@/src/user/user.service';
import {
  FoundMockBankSlip,
  MOCK_BANK_SLIPS,
  MockBankSlip,
  MockBankSlipScenario,
} from './mocks/mock-bank-slips';

@Injectable()
export class PaidSlipsService {
  constructor(
    @InjectRepository(PaidSlip)
    private readonly paidSlipRepository: Repository<PaidSlip>,
    @InjectRepository(SlipPendent)
    private readonly slipPendentRepository: Repository<SlipPendent>,
    private readonly transactionService: TransactionService,
    private readonly walletService: WalletService,
    private readonly userService: UserService,
  ) {}

  async create(createPaidSlipDto: CreatePaidSlipDto) {
    this.isSlipValide(createPaidSlipDto.barcode);
    const mockBankSlip = this.getMockBankSlip(createPaidSlipDto.barcode);
    this.ensureMockBankSlipCanBePaid(mockBankSlip);
    const paidSlipDto = this.createPaidSlipDtoWithMockValue(
      createPaidSlipDto,
      mockBankSlip,
    );
    const wallet: Wallet = await this.walletService.findOne(
      paidSlipDto.walletId,
    );
    await this.transactionService.signTransaction(
      paidSlipDto.transactionPassword,
    );
    this.transactionService.isSufficientBalanceAndCheckTransactionValue(
      wallet.currentAccount.balance,
      paidSlipDto.value,
    );
    if (
      mockBankSlip.scenario !== MockBankSlipScenario.SCHEDULED &&
      this.isBusinessDay()
    ) {
      await this.setTransaction(paidSlipDto);
      const paidSlip = await this.savePaidSlip(paidSlipDto);
      return {
        data: paidSlip,
        message: 'Pagamento concluido com sucesso!',
      };
    }
    const slipPendent: SlipPendent =
      this.slipPendentRepository.create(paidSlipDto);
    await this.slipPendentRepository.save(slipPendent);
    return {
      message: 'Pagamento aguardando compensação',
    };
  }

  async setTransaction(slip: CreatePaidSlipDto) {
    const transactioDTO: CreateTransactionDto = {
      description: 'Boleto',
      name: slip.name,
      transactionsPassword: slip.transactionPassword,
      type: transactionType.DEBIT,
      value: slip.value,
      walletId: slip.walletId,
    };
    await this.transactionService.create(transactioDTO);
  }

  isBusinessDay(): boolean {
    const currentDate = new Date();
    const businessDate = this.getNextBusinessDay(new Date(currentDate));
    return currentDate.getDate() == businessDate.getDate();
  }

  async isPaid(barcode: string) {
    const paidSlipFound = await this.paidSlipRepository.findOne({
      where: { barcode },
    });
    const paidSlipPendentFound = await this.slipPendentRepository.findOne({
      where: { barcode },
    });
    if (paidSlipFound || paidSlipPendentFound)
      throw new ConflictException('Boleto ja esta pago');
  }

  getCurrentDate(today: Date) {
    const day = String(today.getDate()).padStart(2, '0');
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const year = today.getFullYear();
    return `${day}/${month}/${year}`;
  }

  convertDate(dateString: string): Date {
    const [day, month, year] = dateString.split('/').map(Number);
    return new Date(year, month - 1, day);
  }

  isDateExpirated(dateExpirate: Date) {
    const currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);
    dateExpirate.setHours(0, 0, 0, 0);
    if (currentDate > dateExpirate) {
      throw new ConflictException('Boleto expirado!');
    }
  }

  getNextBusinessDay(date = new Date()): Date {
    if (!ehDiaUtil(date)) {
      date.setDate(date.getDate() + 1);
      return this.getNextBusinessDay(date);
    }
    return date;
  }

  isSlipValide(code: string) {
    if (!/^\d+$/.test(code) || ![44, 47].includes(code.length))
      throw new ConflictException('Codigo invalido');
  }

  async findBankSlip(digitado: string) {
    this.isSlipValide(digitado);
    const mockBankSlip = this.getMockBankSlip(digitado);
    this.ensureMockBankSlipCanBeReturned(mockBankSlip);
    const dateExpired = this.convertDate(mockBankSlip.slip.dateForExpirate);
    this.isDateExpirated(dateExpired);

    return {
      data: this.addOperationDates(mockBankSlip.slip),
      message: 'Boleto achado com sucesso',
    };
  }

  async findSlipsPendent() {
    const userId = this.userService.extractUserIdFromToken();
    const userFound = await this.userService.findOneByOrFail('id', userId);
    return {
      data: await this.slipPendentRepository.find({
        where: {
          walletId: userFound.wallet.id,
        },
      }),
    };
  }

  private getMockBankSlip(barcode: string): FoundMockBankSlip {
    const mockBankSlip = MOCK_BANK_SLIPS[barcode];
    if (
      !mockBankSlip ||
      mockBankSlip.scenario === MockBankSlipScenario.NOT_FOUND ||
      !mockBankSlip.slip
    ) {
      throw new NotFoundException('Boleto nao encontrado!');
    }
    return {
      ...mockBankSlip,
      slip: mockBankSlip.slip,
    };
  }

  private ensureMockBankSlipCanBeReturned(mockBankSlip: MockBankSlip) {
    if (mockBankSlip.scenario === MockBankSlipScenario.ALREADY_PAID) {
      throw new ConflictException('Boleto ja esta pago');
    }

    if (mockBankSlip.scenario === MockBankSlipScenario.EXPIRED) {
      throw new ConflictException('Boleto expirado!');
    }
  }

  private ensureMockBankSlipCanBePaid(mockBankSlip: MockBankSlip) {
    this.ensureMockBankSlipCanBeReturned(mockBankSlip);
  }

  private async savePaidSlip(
    createPaidSlipDto: CreatePaidSlipDto,
  ): Promise<PaidSlip> {
    const paidSlipFound = await this.paidSlipRepository.findOne({
      where: { barcode: createPaidSlipDto.barcode },
    });

    if (paidSlipFound) {
      return paidSlipFound;
    }

    const paidSlip: PaidSlip =
      this.paidSlipRepository.create(createPaidSlipDto);
    return await this.paidSlipRepository.save(paidSlip);
  }

  private createPaidSlipDtoWithMockValue(
    createPaidSlipDto: CreatePaidSlipDto,
    mockBankSlip: FoundMockBankSlip,
  ): CreatePaidSlipDto {
    return {
      ...createPaidSlipDto,
      value: Number(mockBankSlip.slip.valueToPay),
    };
  }

  private addOperationDates(slip: returnSlipDto): returnSlipDto {
    return {
      ...slip,
      dateToOperation: this.getCurrentDate(this.getNextBusinessDay(new Date())),
      dateToPay: this.getCurrentDate(new Date()),
    };
  }
}
