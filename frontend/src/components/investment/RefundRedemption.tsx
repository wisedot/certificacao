import React, { useEffect, useState } from "react";
import { useInvestment } from "@/contexts/investmentContext"; // Importe o contexto
import RefundRedemptionContainer from "./RefundRedemptionContainer";
import RefundRedemptionEmptyState from "./RefundRedemptionEmptyState";
import Cookies from "js-cookie";
import jwt, { JwtPayload } from "jsonwebtoken";

interface MarketShare {
  id: string;
}

interface InvestmentData {
  id: string;
  name: string;
  cnpj: string;
  minDeposit: number;
  yearYield: number;
  risk: string;
  dayYield: number;
  daysToRetrieve: number;
  benchmark: string;
  marketValue: number;
  createdAt: string;
  manager: string;
  shareKeeper: string;
  marketValueYearAvg: number;
  redemption: string;
  totalInvested: number;
  totalAvailableForRedemption: number;
  marketShares: MarketShare; // Tipo correto para marketShares
}

interface RefundRedemptionProps {
  selectedRisks: string[];
  nameFilter: string;
}

export default function RefundRedemption({ }: RefundRedemptionProps) {
  const { selectedInvestment } = useInvestment();
  const [investmentData, setInvestmentData] = useState<InvestmentData | null>(null); // Tipo específico para investmentData
  const [, setLoading] = useState(true);

  const token = Cookies.get("token");

  if (!token) {
    throw new Error("Token de autenticação não encontrado");
  }

  let walletId: string = "";

  if (token) {
    const decoded = jwt.decode(token) as JwtPayload;
    walletId = decoded?.idWallet || ""; 
  }

  useEffect(() => {
    const fetchInvestments = async () => {
      try {
        const response = await fetch(
          `http://localhost:3000/investment/wallet-investments/${walletId}`
        );
        if (!response.ok) {
          throw new Error("Erro ao carregar investimentos");
        }
        const data = await response.json();
  
        if (!Array.isArray(data.data) || data.data.length === 0) {
          setInvestmentData(null);
          return;
        }
  
        if (selectedInvestment) {
          const selected = data.data.find((investment: InvestmentData) => 
            investment.marketShares?.id === selectedInvestment.id
          );
  
          if (selected) {
            setInvestmentData({
              ...selected.marketShares, 
              totalInvested: selected.totalInvested,
              totalAvailableForRedemption: selected.totalAvailableForRedemption,
            });
          } else {
            setInvestmentData(null);
          }
        }
      } catch {
        setInvestmentData(null);
      } finally {
        setLoading(false);
      }
    };
  
    fetchInvestments();
  }, [walletId, selectedInvestment]);
  

  if (!investmentData) {
    return <RefundRedemptionEmptyState />;
  }

  return (
    <div>
      <RefundRedemptionContainer investmentData={investmentData} />
    </div>
  );
}
