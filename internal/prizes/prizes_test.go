package prizes

import (
	"errors"
	"math"
	"testing"
)

func TestSplitPoolKeepsTotal(t *testing.T) {
	t.Parallel()

	cases := []int64{0, 1, 7, 100, 999_999, 10_000_000, 640_000_000, 1_234_567_890}
	for _, total := range cases {
		split, err := SplitPool(total)
		if err != nil {
			t.Fatalf("SplitPool(%d) error = %v", total, err)
		}
		sum := split.PrizesMicroUSDC + split.OperationsMicroUSDC + split.CommunityMicroUSDC
		if sum != total {
			t.Fatalf("SplitPool(%d) suma %d", total, sum)
		}
		if split.PrizesMicroUSDC != total*8000/10000 {
			t.Fatalf("SplitPool(%d) prizes = %d", total, split.PrizesMicroUSDC)
		}
	}
}

func TestSplitPoolExample(t *testing.T) {
	t.Parallel()

	// 64 jugadores x 10 USDC (6 decimales) = 640 USDC.
	split, err := SplitPool(640_000_000)
	if err != nil {
		t.Fatal(err)
	}
	if split.PrizesMicroUSDC != 512_000_000 {
		t.Fatalf("prizes = %d", split.PrizesMicroUSDC)
	}
	if split.OperationsMicroUSDC != 96_000_000 {
		t.Fatalf("operations = %d", split.OperationsMicroUSDC)
	}
	if split.CommunityMicroUSDC != 32_000_000 {
		t.Fatalf("community = %d", split.CommunityMicroUSDC)
	}
}

func TestSplitPodiumKeepsTotal(t *testing.T) {
	t.Parallel()

	for total := int64(0); total < 100_000; total += 7 {
		podium, err := SplitPodium(total)
		if err != nil {
			t.Fatal(err)
		}
		sum := podium.FirstMicroUSDC + podium.SecondMicroUSDC + podium.ThirdMicroUSDC
		if sum != total {
			t.Fatalf("SplitPodium(%d) suma %d", total, sum)
		}
	}
}

func TestNegativeAmounts(t *testing.T) {
	t.Parallel()

	if _, err := SplitPool(-1); err == nil {
		t.Fatal("SplitPool(-1) esperaba error")
	}
	if _, err := SplitPodium(-1); err == nil {
		t.Fatal("SplitPodium(-1) esperaba error")
	}
}

func TestAmountTooLarge(t *testing.T) {
	t.Parallel()

	huge := int64(math.MaxInt64)/TotalBasisPoints + 1
	if _, err := SplitPool(huge); !errors.Is(err, ErrAmountTooLarge) {
		t.Fatalf("SplitPool(huge) error = %v", err)
	}
	if _, err := SplitPodium(huge); !errors.Is(err, ErrAmountTooLarge) {
		t.Fatalf("SplitPodium(huge) error = %v", err)
	}
}

func TestPolicyInvariants(t *testing.T) {
	t.Parallel()

	if err := Validate(); err != nil {
		t.Fatal(err)
	}
}
