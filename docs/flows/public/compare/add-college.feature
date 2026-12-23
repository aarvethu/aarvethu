@flow:PUB-COMPARE-ADD @role:public @ui-verified
Feature: Add a college to the comparison
  As a student I want to add another college to my comparison so that I can weigh it against my current choices.

  Background:
    Given I am signed in as a student and I open the "Compare" page

  Scenario: Student adds a college
    When I choose "Add another college"
    Then a picker opens where I can "Search college, city or state"
    And I choose a college from the suggestions
    Then I see "Added to comparison."
    And the college appears as a new column

  Scenario: Student reaches the limit
    Given five colleges are already compared
    When I try to add a sixth
    Then I see "Up to 5 colleges can be compared."
    And the sixth college is not added

  Scenario: Adding fails
    Given the college cannot be added
    When I choose it
    Then I see "Could not update your comparison."
    And the comparison stays as it was
