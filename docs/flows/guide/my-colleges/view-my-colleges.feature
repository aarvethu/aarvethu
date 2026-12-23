@flow:GUIDE-MYCOLLEGES-VIEW @role:guide @ui-verified
Feature: View colleges linked to the guide
  As a guide I want to see the colleges I guide for and their approval status so that I know where I am authorised.

  Background:
    Given I am signed in as a guide and I open the "My Colleges" tab of the guide console

  Scenario: Guide sees linked colleges
    Then I see "My colleges"
    And I see each linked college with its status such as "Self-declared", "College authorised (needs approval)" or "Awaiting college approval"
    And I see the departments listed for each college

  Scenario: Guide opens the department filter
    When I choose the department filter
    Then I see "All departments" and the departments of my linked colleges

  Scenario: No colleges mapped
    Given I guide no college yet
    Then I see "No colleges mapped"
    And I see "Add the colleges you actually guide students for."
