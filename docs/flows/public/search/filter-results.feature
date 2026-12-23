@flow:PUB-SEARCH-FILTER @role:public @ui-verified
Feature: Filter search results
  As a visitor I want to filter results so that only colleges that fit my budget and course plans remain.

  Background:
    Given I am signed out and I open the "Search" results page

  Scenario: Visitor opens and applies filters
    When I choose "Filters"
    Then I see the filter panel with "Location", "Fee range (per year)", "Course level", "Discipline", "Degree" and "Filters"
    And I can search a city with "Search city or state" and set "Minimum fee" and "Maximum fee"
    And I can choose options such as "Hostel available", "Admission open" and "Seats available"
    When I apply the filters
    Then the results and the "colleges found" count update
    And each applied filter appears as a removable chip

  Scenario: Visitor expands more filter options
    When a filter group has more choices
    Then I see "Show more" to reveal them
    And "Show less" hides them again

  Scenario: Filters match nothing
    Given the chosen filters match no college
    Then I see "No colleges match these filters" with "Try adjusting or clearing your filters."
