@flow:PUB-SEARCH-CLEAR @role:public @ui-verified
Feature: Clear all filters
  As a visitor I want to clear every filter at once so that I can start a fresh search.

  Background:
    Given I am signed out and I have chosen one or more filters on the "Search" results page

  Scenario: Visitor clears every filter
    When I choose "Clear all"
    Then every filter chip disappears
    And the keyword, state, course level, fee range and facility filters are reset
    And the results refresh to all colleges with the "colleges found" count updated

  Scenario: Visitor removes one chip
    When I remove a single active chip
    Then only that filter is cleared
    And the remaining filters stay applied

  Scenario: Visitor clears when nothing is chosen
    Given no filter is active
    When I look at the filter controls
    Then "Clear all" has nothing to clear and the full list stays shown
