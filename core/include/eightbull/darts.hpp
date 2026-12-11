#pragma once

#include <array>
#include <string_view>

namespace eightbull::darts {

struct State {
    std::array<int, 2> remaining{501, 501};
    int current_player{0};
    int turn_start_remaining{501};
    int darts_thrown_in_turn{0};
    bool double_out{true};
    bool finished{false};
    int winner{-1};
};

enum class ThrowResult { scored, bust, won, invalid };

// points: 0..60 según la zona alcanzada (0 = fallo, 25 = bull, 50 = doble bull).
[[nodiscard]] ThrowResult apply_throw(State& state, int points, bool is_double) noexcept;
void end_turn(State& state) noexcept;
[[nodiscard]] std::string_view to_string(ThrowResult result) noexcept;

} // namespace eightbull::darts
