cmake_minimum_required(VERSION 3.25)

project(eightbull_core VERSION 0.1.0 LANGUAGES CXX)

option(ENABLE_CRYPTO_ARENA "Compile the optional crypto arena boundary" OFF)
option(EIGHTBULL_WARNINGS_AS_ERRORS "Treat compiler warnings as errors" ON)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(eightbull_rules STATIC
    src/version.cpp
    src/eight_ball.cpp
    src/darts.cpp
    src/cricket.cpp
)

target_include_directories(eightbull_rules PUBLIC include)

target_compile_options(eightbull_rules PRIVATE
    -Wall
    -Wextra
    -Wpedantic
    -Wshadow
    -Wconversion
)

if(EIGHTBULL_WARNINGS_AS_ERRORS)
    target_compile_options(eightbull_rules PRIVATE -Werror)
endif()

if(ENABLE_CRYPTO_ARENA)
    target_sources(eightbull_rules PRIVATE src/arena_bridge.cpp)
    target_compile_definitions(eightbull_rules PUBLIC ENABLE_CRYPTO_ARENA=1)
endif()

include(CTest)

if(BUILD_TESTING)
    add_executable(eightbull_rules_tests tests/rules_tests.cpp)
    target_link_libraries(eightbull_rules_tests PRIVATE eightbull_rules)
    target_compile_options(eightbull_rules_tests PRIVATE -Wall -Wextra -Wpedantic -Werror)
    add_test(NAME eightbull_rules_tests COMMAND eightbull_rules_tests)
endif()
