#pragma once

#include <array>
#include <string_view>

namespace eightbull::cricket {

inline constexpr int kTargetCount = 7;
inline constexpr std::array<int, kTargetCount> kTargetValues{20, 19, 18, 17, 16, 15, 25};

struct State {
    std::array<std::array<int, kTargetCount>, 2> marks{};
    std::array<int, 2> score{0, 0};
    int current_player{0};
    bool finished{false};
    int winner{-1};
};

enum class HitResult { marked, scored, closed, won, invalid };

// target debe ser 15..20 o 25. multiplier: 1 simple, 2 doble, 3 triple (bull solo 1 o 2).
[[nodiscard]] HitResult apply_hit(State& state, int target, int multiplier) noexcept;
[[nodiscard]] std::string_view to_string(HitResult result) noexcept;

} // namespace eightbull::cricket
