package prizes

import (
	"errors"
	"fmt"
	"math"
)

const (
	PrizeBasisPoints       int64 = 8000
	OperationsBasisPoints  int64 = 1500
	CommunityBasisPoints   int64 = 500
	TotalBasisPoints       int64 = 10000
	FirstPlaceBasisPoints  int64 = 5000
	SecondPlaceBasisPoints int64 = 3000
	ThirdPlaceBasisPoints  int64 = 2000
)

var (
	ErrNegativeAmount = errors.New("amount cannot be negative")
	ErrAmountTooLarge = errors.New("amount is too large")
)

// Policy es la única representación pública del reparto 80/15/5.
type Policy struct {
	PrizeBasisPoints      int64    `json:"prizeBasisPoints"`
	OperationsBasisPoints int64    `json:"operationsBasisPoints"`
	CommunityBasisPoints  int64    `json:"communityBasisPoints"`
	PodiumBasisPoints     [3]int64 `json:"podiumBasisPoints"`
}

func CurrentPolicy() Policy {
	return Policy{
		PrizeBasisPoints:      PrizeBasisPoints,
		OperationsBasisPoints: OperationsBasisPoints,
		CommunityBasisPoints:  CommunityBasisPoints,
		PodiumBasisPoints: [3]int64{
			FirstPlaceBasisPoints,
			SecondPlaceBasisPoints,
			ThirdPlaceBasisPoints,
		},
	}
}

type Split struct {
	TotalMicroUSDC      int64 `json:"totalMicroUsdc"`
	PrizesMicroUSDC     int64 `json:"prizesMicroUsdc"`
	OperationsMicroUSDC int64 `json:"operationsMicroUsdc"`
	CommunityMicroUSDC  int64 `json:"communityMicroUsdc"`
}

// SplitPool reparte el total en micro-USDC sin perder unidades por redondeo.
// El resto se asigna a operaciones para que la suma sea exactamente el total.
func SplitPool(total int64) (Split, error) {
	if total < 0 {
		return Split{}, ErrNegativeAmount
	}
	if total > math.MaxInt64/TotalBasisPoints {
		return Split{}, ErrAmountTooLarge
	}
	prizes := total * PrizeBasisPoints / TotalBasisPoints
	operations := total * OperationsBasisPoints / TotalBasisPoints
	community := total * CommunityBasisPoints / TotalBasisPoints
	operations += total - prizes - operations - community
	return Split{
		TotalMicroUSDC:      total,
		PrizesMicroUSDC:     prizes,
		OperationsMicroUSDC: operations,
		CommunityMicroUSDC:  community,
	}, nil
}

type Podium struct {
	FirstMicroUSDC  int64 `json:"firstMicroUsdc"`
	SecondMicroUSDC int64 `json:"secondMicroUsdc"`
	ThirdMicroUSDC  int64 `json:"thirdMicroUsdc"`
}

// SplitPodium reparte el prize pool 50/30/20. El resto va al primer puesto.
func SplitPodium(prizePool int64) (Podium, error) {
	if prizePool < 0 {
		return Podium{}, ErrNegativeAmount
	}
	if prizePool > math.MaxInt64/TotalBasisPoints {
		return Podium{}, ErrAmountTooLarge
	}
	first := prizePool * FirstPlaceBasisPoints / TotalBasisPoints
	second := prizePool * SecondPlaceBasisPoints / TotalBasisPoints
	third := prizePool * ThirdPlaceBasisPoints / TotalBasisPoints
	first += prizePool - first - second - third
	return Podium{
		FirstMicroUSDC:  first,
		SecondMicroUSDC: second,
		ThirdMicroUSDC:  third,
	}, nil
}

func Validate() error {
	sum := PrizeBasisPoints + OperationsBasisPoints + CommunityBasisPoints
	if sum != TotalBasisPoints {
		return fmt.Errorf("prize split sums to %d, want %d", sum, TotalBasisPoints)
	}
	podium := FirstPlaceBasisPoints + SecondPlaceBasisPoints + ThirdPlaceBasisPoints
	if podium != TotalBasisPoints {
		return fmt.Errorf("podium split sums to %d, want %d", podium, TotalBasisPoints)
	}
	return nil
}
