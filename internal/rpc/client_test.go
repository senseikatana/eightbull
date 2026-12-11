package rpc

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHead(t *testing.T) {
	t.Parallel()

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Method string `json:"method"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Fatal(err)
		}
		if request.Method != "eth_blockNumber" {
			t.Fatalf("method = %s", request.Method)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":1,"result":"0x64"}`))
	}))
	defer server.Close()

	client := New(server.URL, "")
	head, err := client.Head(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if head != 100 {
		t.Fatalf("head = %d", head)
	}
}

func TestGetLogs(t *testing.T) {
	t.Parallel()

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Method string `json:"method"`
			Params []struct {
				FromBlock string `json:"fromBlock"`
				ToBlock   string `json:"toBlock"`
			} `json:"params"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Fatal(err)
		}
		if request.Method != "eth_getLogs" {
			t.Fatalf("method = %s", request.Method)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":2,"result":[
			{
				"address":"0x036cbd53842c5426634e7929541ec2318f3dcf7e",
				"topics":[
					"0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
					"0x00000000000000000000000000000000000000000000000000000000000000a1",
					"0x00000000000000000000000000000000000000000000000000000000000000aa"
				],
				"data":"0x0000000000000000000000000000000000000000000000000000000000989681",
				"blockNumber":"0x64",
				"blockHash":"0xABC",
				"transactionHash":"0xdddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
				"logIndex":"0x2",
				"removed":false
			}
		]}`))
	}))
	defer server.Close()

	client := New(server.URL, "")
	logs, err := client.GetLogs(context.Background(), 1, 100,
		"0x036cbd53842c5426634e7929541ec2318f3dcf7e",
		"0x00000000000000000000000000000000000000aa")
	if err != nil {
		t.Fatal(err)
	}
	if len(logs) != 1 {
		t.Fatalf("logs = %d", len(logs))
	}
	if logs[0].AmountMicroUSDC != 10_000_001 {
		t.Fatalf("amount = %d", logs[0].AmountMicroUSDC)
	}
	if logs[0].From != "0x00000000000000000000000000000000000000a1" {
		t.Fatalf("from = %s", logs[0].From)
	}
	if logs[0].BlockNumber != 100 || logs[0].LogIndex != 2 {
		t.Fatalf("block/log = %d/%d", logs[0].BlockNumber, logs[0].LogIndex)
	}
}

func TestDecodeTransferLogIgnoresOtherEvents(t *testing.T) {
	t.Parallel()

	_, ok, err := decodeTransferLog(logEntry{
		Topics: []string{"0x0000000000000000000000000000000000000000000000000000000000000000"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if ok {
		t.Fatal("un log que no es Transfer no debe decodificarse")
	}
}

func TestDecodeTransferLogRejectsBadAmount(t *testing.T) {
	t.Parallel()

	_, _, err := decodeTransferLog(logEntry{
		Address: "0x036cbd53842c5426634e7929541ec2318f3dcf7e",
		Topics: []string{
			transferTopic,
			"0x00000000000000000000000000000000000000000000000000000000000000a1",
			"0x00000000000000000000000000000000000000000000000000000000000000aa",
		},
		Data:        "0x00",
		BlockNumber: "0x64",
		LogIndex:    "0x1",
	})
	if err == nil {
		t.Fatal("esperaba error de importe")
	}
}
