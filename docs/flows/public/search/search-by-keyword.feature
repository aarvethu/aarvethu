@flow:PUB-SEARCH-QUERY @role:public @ui-verified
Feature: Search by keyword
  As a visitor I want to search by name, course or location so that I can find the colleges I mean.

  Background:
    Given I am signed out and I open the "Search" results page

  Scenario: Visitor searches by keyword
    When I type "Pune" in the "Search by college name, course or location…" box
    And I press Enter or choose "Search"
    Then the results refresh to colleges matching "Pune"
    And the number of "colleges found" updates

  Scenario: Visitor narrows by state
    When I choose a state from the "Filter by state" selector
    Then the results refresh to that state
    And the state appears as an active filter chip

  Scenario: Visitor clears the keyword
    When I remove the text from the search box and search again
    Then every college returns to the list
    And other filters stay applied
