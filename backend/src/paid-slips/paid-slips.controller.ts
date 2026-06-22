import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { PaidSlipsService } from './paid-slips.service';
import { CreatePaidSlipDto } from './dto/create-paid-slip.dto';
import { JwtAuthGuard } from '@/src/auth/jwt-auth/jwt-auth.guard';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AttemptInterceptor } from '../common/middlewares/attempt.interceptor';
import { MOCK_BANK_SLIP_CODES } from './mocks/mock-bank-slips';

const BANK_SLIP_TEST_MATRIX = [
  `Sucesso: ${MOCK_BANK_SLIP_CODES.SUCCESS}`,
  `Boleto ja esta pago: ${MOCK_BANK_SLIP_CODES.ALREADY_PAID}`,
  `Boleto expirado: ${MOCK_BANK_SLIP_CODES.EXPIRED}`,
  `Saldo insuficiente: ${MOCK_BANK_SLIP_CODES.INSUFFICIENT_BALANCE}`,
  `Boleto nao encontrado: ${MOCK_BANK_SLIP_CODES.NOT_FOUND}`,
  `Pagamento agendado/pendente: ${MOCK_BANK_SLIP_CODES.SCHEDULED}`,
  'Codigo invalido: qualquer valor nao numerico ou com tamanho diferente de 44/47',
].join('\n');

const PAID_SLIP_BODY_EXAMPLE = {
  name: 'Joao Silva',
  transactionPassword: 'senha criptografada',
  value: 150.75,
  walletId: 'id da carteira valido',
};

@Controller('paid-slips')
export class PaidSlipsController {
  constructor(private readonly paidSlipsService: PaidSlipsService) {}

  @UseInterceptors(AttemptInterceptor)
  @UseGuards(JwtAuthGuard)
  @Post()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cria um pagamento de boleto',
    description: `Realiza o pagamento imediato se for dia util ou paga no proximo dia util.\n\n${BANK_SLIP_TEST_MATRIX}`,
  })
  @ApiBody({
    type: CreatePaidSlipDto,
    examples: {
      sucesso: {
        summary: 'Sucesso',
        value: {
          barcode: MOCK_BANK_SLIP_CODES.SUCCESS,
          ...PAID_SLIP_BODY_EXAMPLE,
        },
      },
      boletoJaPago: {
        summary: 'Boleto ja pago',
        value: {
          barcode: MOCK_BANK_SLIP_CODES.ALREADY_PAID,
          ...PAID_SLIP_BODY_EXAMPLE,
        },
      },
      boletoExpirado: {
        summary: 'Boleto expirado',
        value: {
          barcode: MOCK_BANK_SLIP_CODES.EXPIRED,
          ...PAID_SLIP_BODY_EXAMPLE,
        },
      },
      saldoInsuficiente: {
        summary: 'Saldo insuficiente',
        value: {
          barcode: MOCK_BANK_SLIP_CODES.INSUFFICIENT_BALANCE,
          ...PAID_SLIP_BODY_EXAMPLE,
        },
      },
      boletoNaoEncontrado: {
        summary: 'Boleto nao encontrado',
        value: {
          barcode: MOCK_BANK_SLIP_CODES.NOT_FOUND,
          ...PAID_SLIP_BODY_EXAMPLE,
        },
      },
      pagamentoAgendado: {
        summary: 'Pagamento agendado/pendente',
        value: {
          barcode: MOCK_BANK_SLIP_CODES.SCHEDULED,
          ...PAID_SLIP_BODY_EXAMPLE,
        },
      },
      codigoInvalido: {
        summary: 'Codigo invalido',
        value: {
          barcode: 'codigo-invalido',
          ...PAID_SLIP_BODY_EXAMPLE,
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Resposta para pagamento processado',
    content: {
      'application/json': {
        examples: {
          pagamentoConcluido: {
            summary: 'Pagamento concluído',
            value: {
              timestamp: '2025-02-11T12:15:06.636Z',
              statusCode: 201,
              error: false,
              message: 'Pagamento concluído com sucesso!',
              data: {
                barcode: 'codigo de barras',
                id: 'id do boleto pago',
              },
            },
          },
          pagamentoAgendado: {
            summary: 'Pagamento aguardando compensação',
            value: {
              timestamp: '2025-02-11T12:15:06.636Z',
              statusCode: 201,
              error: false,
              message: 'Pagamento aguardando compensação',
              data: null,
              count: null,
              totalCount: null,
            },
          },
        },
      },
    },
  })
  @ApiConflictResponse({
    description: 'Conflito na operação',
    content: {
      'application/json': {
        examples: {
          codigoInvalido: {
            summary: 'Codigo invalido',
            value: {
              statusCode: 409,
              message: 'Codigo invalido',
              error: true,
            },
          },
          boletoPago: {
            summary: 'Boleto ja esta pago',
            value: {
              statusCode: 409,
              message: 'Boleto ja esta pago',
              error: true,
            },
          },
          boletoExpirado: {
            summary: 'Boleto expirado',
            value: {
              statusCode: 409,
              message: 'Boleto expirado!',
              error: true,
            },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Saldo insuficiente',
    schema: {
      example: {
        statusCode: 400,
        message: 'Saldo insuficiente',
        error: true,
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Token inválido ou expirado | Senha transacional incorreta',
    schema: {
      example: {
        statusCode: 401,
        message: 'Token inválido ou expirado | Senha transacional incorreta',
        error: true,
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Carteira ou boleto não encontrado',
    content: {
      'application/json': {
        examples: {
          boletoNaoEncontrado: {
            summary: 'Boleto nao encontrado',
            value: {
              statusCode: 404,
              message: 'Boleto nao encontrado!',
              error: true,
            },
          },
          carteiraNaoEncontrada: {
            summary: 'Carteira nao encontrada',
            value: {
              statusCode: 404,
              message: 'Carteira não encontrada',
              error: true,
            },
          },
        },
      },
    },
  })
  create(@Body() createPaidSlipDto: CreatePaidSlipDto) {
    return this.paidSlipsService.create(createPaidSlipDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('/pendent')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Buscar boletos pendentes' })
  @ApiResponse({
    status: 200,
    description: 'Lista de boletos pendentes.',
    content: {
      'application/json': {
        examples: {
          boletosEncontrados: {
            summary: 'Boletos pendentes encontrados',
            value: {
              timestamp: '2025-02-15T18:31:39.103Z',
              statusCode: 200,
              error: false,
              message: null,
              count: 1,
              totalCount: 1,
              data: [
                {
                  id: '2849dcec-8169-4861-af39-63227c77515f',
                  barcode: '00199999500000011110000003406098002922618717',
                  name: 'Arthur Santos',
                  value: '11.11',
                  walletId: 'fc349c1c-fff5-4d0a-9971-873961c7d456',
                },
              ],
            },
          },
          nenhumBoleto: {
            summary: 'Nenhum boleto pendente encontrado',
            value: {
              timestamp: '2025-02-15T18:31:39.103Z',
              statusCode: 200,
              error: false,
              message: null,
              count: 0,
              totalCount: 0,
              data: [],
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Token inválido ou expirado.',
    schema: {
      example: {
        statusCode: 401,
        message: 'Token inválido ou expirado',
        error: true,
      },
    },
  })
  getSlipPendent() {
    return this.paidSlipsService.findSlipsPendent();
  }

  @UseGuards(JwtAuthGuard)
  @Get('/:code')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Busca um boleto bancário pelo código digitado',
    description: BANK_SLIP_TEST_MATRIX,
  })
  @ApiParam({
    name: 'code',
    type: String,
    description: `Codigo do boleto bancario.\n\n${BANK_SLIP_TEST_MATRIX}`,
    required: true,
    example: MOCK_BANK_SLIP_CODES.SUCCESS,
  })
  @ApiResponse({
    status: 200,
    description: 'Boleto achado com sucesso',
    content: {
      'application/json': {
        examples: {
          sucesso: {
            summary: 'Sucesso',
            value: {
              message: 'Boleto achado com sucesso',
              data: {
                barcode: MOCK_BANK_SLIP_CODES.SUCCESS,
                nominalValue: 150.75,
                valueToPay: 150.75,
              },
            },
          },
          saldoInsuficiente: {
            summary: 'Saldo insuficiente',
            value: {
              message: 'Boleto achado com sucesso',
              data: {
                barcode: MOCK_BANK_SLIP_CODES.INSUFFICIENT_BALANCE,
                nominalValue: 99999999.99,
                valueToPay: 99999999.99,
              },
            },
          },
          pagamentoAgendado: {
            summary: 'Pagamento agendado/pendente',
            value: {
              message: 'Boleto achado com sucesso',
              data: {
                barcode: MOCK_BANK_SLIP_CODES.SCHEDULED,
                nominalValue: 150.75,
                valueToPay: 150.75,
              },
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Boleto não encontrado',
    content: {
      'application/json': {
        example: {
          message: 'Boleto nao encontrado!',
          error: 'Not Found',
          statusCode: 404,
        },
      },
    },
  })
  @ApiResponse({
    status: 409,
    description: 'Codigo invalido, boleto pago ou boleto expirado',
    content: {
      'application/json': {
        examples: {
          codigoInvalido: {
            summary: 'Codigo invalido',
            value: {
              message: 'Codigo invalido',
              error: 'Conflict',
              statusCode: 409,
            },
          },
          boletoPago: {
            summary: 'Boleto ja esta pago',
            value: {
              message: 'Boleto ja esta pago',
              error: 'Conflict',
              statusCode: 409,
            },
          },
          boletoExpirado: {
            summary: 'Boleto expirado',
            value: {
              message: 'Boleto expirado!',
              error: 'Conflict',
              statusCode: 409,
            },
          },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Token inválido ou expirado',
    schema: {
      example: {
        statusCode: 401,
        message: 'Token inválido ou expirado',
        error: true,
      },
    },
  })
  getSlip(@Param('code') code: string) {
    return this.paidSlipsService.findBankSlip(code);
  }
}
